/**
 * Admin API, served on the admin portal's origin under /api behind Cloudflare Access. Hands out sealed boxes
 * only; the portal opens them in the browser. Every read of identity material or evidence is audited.
 */
import {
  CASE_STATUSES,
  SaveWorkRequestSchema,
  SealedBoxSchema,
  SetStatusRequestSchema,
  type AdminCase,
  type AuditEntry,
  type SealedBox,
} from '@legalpuente/schema';
import { Hono, type Context } from 'hono';
import { authenticate } from './access';
import { now, type Env } from './env';
import { CASE_CODE } from './secret';
import { registerStaffRoutes } from './staff';

export type AdminEnv = { Bindings: Env; Variables: { actor: string } };
export type AuditAction = AuditEntry['action'];
export type Audit = (c: Context<AdminEnv>, action: AuditAction, caseCode: string | null, subject?: string) => Promise<unknown>;

interface CaseRow {
  case_code: string;
  received_at: string;
  status: (typeof CASE_STATUSES)[number];
  status_updated_at: string;
  testimony: string;
  work: string | null;
  work_updated_at: string | null;
  work_updated_by: string | null;
  has_identity: number;
}

const sealed = (json: string): SealedBox => SealedBoxSchema.parse(JSON.parse(json));

export function createAdminApp() {
  const app = new Hono<AdminEnv>();

  app.use('*', async (c, next) => {
    const who = await authenticate(c.req.raw, c.env);
    if (!who.ok) return c.json({ error: who.reason }, 401);
    c.set('actor', who.email);
    await next();
    c.header('cache-control', 'no-store');
    c.header('referrer-policy', 'no-referrer');
  });

  const audit: Audit = (c, action, caseCode, subject) =>
    c.env.DB.prepare('INSERT INTO audit (at, actor, action, case_code, subject) VALUES (?, ?, ?, ?, ?)')
      .bind(now(), c.get('actor'), action, caseCode, subject ?? null)
      .run();

  const caseExists = async (c: Context<AdminEnv>, code: string) =>
    CASE_CODE.test(code) &&
    (await c.env.DB.prepare('SELECT 1 AS found FROM cases WHERE case_code = ?').bind(code).first()) !== null;

  app.get('/api/me', (c) => c.json({ email: c.get('actor') }));

  app.get('/api/cases', async (c) => {
    const db = c.env.DB;
    const [cases, evidence, messages] = await db.batch([
      db.prepare(
        `SELECT case_code, received_at, status, status_updated_at, testimony, work, work_updated_at, work_updated_by,
           identity IS NOT NULL AS has_identity
         FROM cases ORDER BY received_at DESC`,
      ),
      db.prepare('SELECT upload_id, case_code, size FROM evidence WHERE case_code IS NOT NULL ORDER BY uploaded_at'),
      db.prepare('SELECT case_code, at, body, author FROM messages ORDER BY id'),
    ]);
    const evidenceByCase = groupBy(
      (evidence!.results as { upload_id: string; case_code: string; size: number }[]).map((e) => ({
        code: e.case_code,
        item: { uploadId: e.upload_id, size: e.size },
      })),
    );
    const messagesByCase = groupBy(
      (messages!.results as { case_code: string; at: string; body: string; author: string }[]).map((m) => ({
        code: m.case_code,
        item: { at: m.at, body: m.body, author: m.author },
      })),
    );
    const list: AdminCase[] = (cases!.results as unknown as CaseRow[]).map((row) => ({
      caseCode: row.case_code,
      receivedAt: row.received_at,
      status: row.status,
      statusUpdatedAt: row.status_updated_at,
      testimony: sealed(row.testimony),
      work: row.work ? sealed(row.work) : null,
      workUpdatedAt: row.work_updated_at,
      workUpdatedBy: row.work_updated_by,
      hasIdentity: row.has_identity === 1,
      evidence: evidenceByCase.get(row.case_code) ?? [],
      messages: messagesByCase.get(row.case_code) ?? [],
    }));
    await audit(c, 'list_cases', null);
    return c.json({ cases: list });
  });

  app.get('/api/cases/:code/identity', async (c) => {
    const code = c.req.param('code');
    const row = CASE_CODE.test(code)
      ? await c.env.DB.prepare('SELECT consent_signature, identity FROM cases WHERE case_code = ?')
          .bind(code)
          .first<{ consent_signature: string; identity: string | null }>()
      : null;
    if (!row) return c.json({ error: 'not_found' }, 404);
    await audit(c, 'reveal_identity', code);
    return c.json({
      consentSignature: sealed(row.consent_signature),
      identity: row.identity ? sealed(row.identity) : null,
    });
  });

  app.get('/api/evidence/:uploadId', async (c) => {
    const uploadId = c.req.param('uploadId');
    if (!c.env.EVIDENCE) return c.json({ error: 'evidence_storage_unavailable' }, 503);
    const row = await c.env.DB.prepare('SELECT case_code FROM evidence WHERE upload_id = ? AND case_code IS NOT NULL')
      .bind(uploadId)
      .first<{ case_code: string }>();
    const object = row ? await c.env.EVIDENCE.get(`evidence/${uploadId}`) : null;
    if (!row || !object) return c.json({ error: 'not_found' }, 404);
    await audit(c, 'download_evidence', row.case_code);
    return new Response(object.body, {
      headers: { 'content-type': 'application/octet-stream', 'cache-control': 'no-store' },
    });
  });

  app.put('/api/cases/:code/work', async (c) => {
    const code = c.req.param('code');
    const parsed = SaveWorkRequestSchema.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) return c.json({ error: 'invalid_work' }, 400);
    if (!(await caseExists(c, code))) return c.json({ error: 'not_found' }, 404);
    const at = now();
    await c.env.DB.prepare('UPDATE cases SET work = ?, work_updated_at = ?, work_updated_by = ? WHERE case_code = ?')
      .bind(JSON.stringify(parsed.data.work), at, c.get('actor'), code)
      .run();
    await audit(c, 'save_work', code);
    return c.json({ workUpdatedAt: at, workUpdatedBy: c.get('actor') });
  });

  app.post('/api/cases/:code/status', async (c) => {
    const code = c.req.param('code');
    const parsed = SetStatusRequestSchema.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) return c.json({ error: 'invalid_status' }, 400);
    if (!(await caseExists(c, code))) return c.json({ error: 'not_found' }, 404);
    const db = c.env.DB;
    const at = now();
    const { status, message } = parsed.data;
    await db.batch([
      db.prepare('UPDATE cases SET status = ?, status_updated_at = ? WHERE case_code = ?').bind(status, at, code),
      ...(message
        ? [db.prepare('INSERT INTO messages (case_code, at, body, author) VALUES (?, ?, ?, ?)').bind(code, at, message, c.get('actor'))]
        : []),
    ]);
    await audit(c, 'set_status', code);
    return c.json({ status, statusUpdatedAt: at });
  });

  app.get('/api/audit', async (c) => {
    const code = c.req.query('case');
    const columns = 'SELECT at, actor, action, case_code, subject FROM audit';
    const statement = code
      ? c.env.DB.prepare(`${columns} WHERE case_code = ? ORDER BY id DESC LIMIT 500`).bind(code)
      : c.env.DB.prepare(`${columns} ORDER BY id DESC LIMIT 500`);
    const { results } = await statement.all<{
      at: string;
      actor: string;
      action: AuditAction;
      case_code: string | null;
      subject: string | null;
    }>();
    const entries: AuditEntry[] = results.map((r) => ({
      at: r.at,
      actor: r.actor,
      action: r.action,
      caseCode: r.case_code,
      subject: r.subject,
    }));
    return c.json({ entries });
  });

  registerStaffRoutes(app, audit);

  app.notFound((c) => c.json({ error: 'not_found' }, 404));
  return app;
}

function groupBy<T>(rows: { code: string; item: T }[]): Map<string, T[]> {
  const map = new Map<string, T[]>();
  for (const { code, item } of rows) {
    const list = map.get(code);
    if (list) list.push(item);
    else map.set(code, [item]);
  }
  return map;
}
