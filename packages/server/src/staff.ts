/**
 * Passkey unlock for staff. The server stores, per member, a public key and a private key encrypted under a key only
 * the member's passkey can derive, plus organization keys sealed to that public key by someone who holds them.
 * It can neither unwrap nor read any of it. Access rules:
 * - anyone signed in may enroll or re-enroll their own passkey (re-enrolling drops their grants: new member key);
 * - a grant for a role may be written by a member who already holds that role, or by a member for themselves
 *   (importing the key file on first setup); a grant must be sealed to the member's current key id;
 * - holders of a role may revoke it from anyone; anyone may drop their own.
 */
import {
  GrantRequestSchema,
  KEY_ROLES,
  StaffEnrollmentSchema,
  type KeyRole,
  type StaffGrant,
  type StaffMe,
  type StaffMember,
} from '@legalpuente/schema';
import type { Context, Hono } from 'hono';
import type { AdminEnv, Audit } from './admin';
import { now } from './env';

interface MemberRow {
  email: string;
  credential_id: string;
  prf_salt: string;
  kid: string;
  public_jwk: string;
  wrapped_key: string;
  enrolled_at: string;
}

interface GrantRow {
  email: string;
  role: KeyRole;
  sealed: string;
  granted_by: string;
  granted_at: string;
}

const isRole = (value: string): value is KeyRole => (KEY_ROLES as readonly string[]).includes(value);

export function registerStaffRoutes(app: Hono<AdminEnv>, audit: Audit) {
  const member = (c: Context<AdminEnv>, email: string) =>
    c.env.DB.prepare('SELECT * FROM staff_members WHERE email = ?').bind(email).first<MemberRow>();

  const holds = async (c: Context<AdminEnv>, role: KeyRole) =>
    (await c.env.DB.prepare('SELECT 1 AS held FROM staff_grants WHERE email = ? AND role = ?').bind(c.get('actor'), role).first()) !==
    null;

  app.get('/api/staff/me', async (c) => {
    const email = c.get('actor');
    const row = await member(c, email);
    const { results } = await c.env.DB.prepare('SELECT * FROM staff_grants WHERE email = ? ORDER BY role')
      .bind(email)
      .all<GrantRow>();
    const me: StaffMe = {
      email,
      enrollment: row
        ? {
            credentialId: row.credential_id,
            prfSalt: row.prf_salt,
            kid: row.kid,
            publicJwk: JSON.parse(row.public_jwk),
            wrappedKey: JSON.parse(row.wrapped_key),
            enrolledAt: row.enrolled_at,
          }
        : null,
      grants: results.map(
        (g): StaffGrant => ({ role: g.role, sealed: JSON.parse(g.sealed), grantedBy: g.granted_by, grantedAt: g.granted_at }),
      ),
    };
    return c.json(me);
  });

  app.put('/api/staff/me', async (c) => {
    const parsed = StaffEnrollmentSchema.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) return c.json({ error: 'invalid_enrollment' }, 400);
    const e = parsed.data;
    const email = c.get('actor');
    const db = c.env.DB;
    try {
      await db.batch([
        db.prepare('DELETE FROM staff_grants WHERE email = ?').bind(email),
        db.prepare('DELETE FROM staff_members WHERE email = ?').bind(email),
        db.prepare(
          `INSERT INTO staff_members (email, credential_id, prf_salt, kid, public_jwk, wrapped_key, enrolled_at)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
        ).bind(email, e.credentialId, e.prfSalt, e.kid, JSON.stringify(e.publicJwk), JSON.stringify(e.wrappedKey), now()),
      ]);
    } catch (error) {
      if (String(error).includes('staff_members.kid')) return c.json({ error: 'kid_taken' }, 409);
      throw error;
    }
    await audit(c, 'enroll_passkey', null, email);
    return c.json({ enrolled: true });
  });

  app.get('/api/staff', async (c) => {
    const db = c.env.DB;
    const [members, grants] = await db.batch([
      db.prepare('SELECT * FROM staff_members ORDER BY email'),
      db.prepare('SELECT email, role, granted_by, granted_at FROM staff_grants ORDER BY role'),
    ]);
    const rolesOf = new Map<string, StaffMember['roles']>();
    for (const g of grants!.results as Omit<GrantRow, 'sealed'>[]) {
      const list = rolesOf.get(g.email) ?? [];
      list.push({ role: g.role, grantedBy: g.granted_by, grantedAt: g.granted_at });
      rolesOf.set(g.email, list);
    }
    const list: StaffMember[] = (members!.results as MemberRow[]).map((m) => ({
      email: m.email,
      enrolledAt: m.enrolled_at,
      kid: m.kid,
      publicJwk: JSON.parse(m.public_jwk),
      roles: rolesOf.get(m.email) ?? [],
    }));
    return c.json({ members: list });
  });

  app.put('/api/staff/:email/grants/:role', async (c) => {
    const email = c.req.param('email');
    const role = c.req.param('role');
    if (!isRole(role)) return c.json({ error: 'unknown_role' }, 404);
    const parsed = GrantRequestSchema.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) return c.json({ error: 'invalid_grant' }, 400);
    const target = await member(c, email);
    if (!target) return c.json({ error: 'not_enrolled' }, 404);
    if (parsed.data.sealed.kid !== target.kid) return c.json({ error: 'wrong_recipient' }, 400);
    if (email !== c.get('actor') && !(await holds(c, role))) return c.json({ error: 'not_a_holder' }, 403);
    await c.env.DB.prepare(
      `INSERT INTO staff_grants (email, role, sealed, granted_by, granted_at) VALUES (?, ?, ?, ?, ?)
       ON CONFLICT (email, role) DO UPDATE SET sealed = excluded.sealed, granted_by = excluded.granted_by, granted_at = excluded.granted_at`,
    )
      .bind(email, role, JSON.stringify(parsed.data.sealed), c.get('actor'), now())
      .run();
    await audit(c, 'grant_key', null, `${email}:${role}`);
    return c.json({ granted: true });
  });

  app.delete('/api/staff/:email/grants/:role', async (c) => {
    const email = c.req.param('email');
    const role = c.req.param('role');
    if (!isRole(role)) return c.json({ error: 'unknown_role' }, 404);
    if (email !== c.get('actor') && !(await holds(c, role))) return c.json({ error: 'not_a_holder' }, 403);
    await c.env.DB.prepare('DELETE FROM staff_grants WHERE email = ? AND role = ?').bind(email, role).run();
    await audit(c, 'revoke_key', null, `${email}:${role}`);
    return c.json({ revoked: true });
  });

  app.delete('/api/staff/:email', async (c) => {
    const email = c.req.param('email');
    if (email !== c.get('actor') && !(await holds(c, 'testimony'))) return c.json({ error: 'not_a_holder' }, 403);
    const db = c.env.DB;
    await db.batch([
      db.prepare('DELETE FROM staff_grants WHERE email = ?').bind(email),
      db.prepare('DELETE FROM staff_members WHERE email = ?').bind(email),
    ]);
    await audit(c, 'remove_member', null, email);
    return c.json({ removed: true });
  });
}
