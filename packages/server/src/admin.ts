/**
 * Admin API, served on the admin portal's origin under /api behind Cloudflare Access. Hands out sealed boxes
 * only; the portal opens them in the browser. Every read of identity material or evidence is audited.
 */
import {
  CASE_STATUSES,
  MANIFEST_PROTOCOL_VERSION,
  SaveWorkRequestSchema,
  SealedBoxSchema,
  SetStatusRequestSchema,
  type AdminCase,
  type AuditEntry,
  type SealedBox,
} from '@legalpuente/schema';
import { Hono, type Context } from 'hono';
import { authenticate } from './access';
import { buildCaseManifest, collectManifestObjects, ManifestError } from './batch';
import { now, type Env } from './env';
import { registerOtsRoutes } from './ots';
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
  appends_to: string | null;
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
    const [cases, evidence] = await db.batch([
      db.prepare(
        `SELECT case_code, received_at, status, status_updated_at, testimony, work, work_updated_at, work_updated_by,
           identity IS NOT NULL AS has_identity, appends_to
         FROM cases ORDER BY received_at DESC, rowid DESC`,
      ),
      db.prepare('SELECT upload_id, case_code, size FROM evidence WHERE case_code IS NOT NULL ORDER BY uploaded_at'),
    ]);
    const evidenceByCase = groupBy(
      (evidence!.results as { upload_id: string; case_code: string; size: number }[]).map((e) => ({
        code: e.case_code,
        item: { uploadId: e.upload_id, size: e.size },
      })),
    );
    const rows = cases!.results as unknown as CaseRow[];
    // Rows are newest first; additions are listed oldest first.
    const additionsByCase = groupBy(
      rows
        .filter((row) => row.appends_to !== null)
        .reverse()
        .map((row) => ({ code: row.appends_to!, item: row.case_code })),
    );
    const list: AdminCase[] = rows.map((row) => ({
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
      appendsTo: row.appends_to,
      additions: additionsByCase.get(row.case_code) ?? [],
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
    const work = JSON.stringify(parsed.data.work);
    // Saving sealed work also appends a manifest revision (A2): the new work text joins the case's full
    // object set, and the revision registers the digests of exactly these bytes. Revisions are append-only —
    // an earlier revision keeps the digests of the work bytes it registered (the column itself keeps only
    // the latest text), corrections are new revisions, and saving the same bytes again changes nothing.
    for (let attempt = 0; attempt < 3; attempt++) {
      const row = await c.env.DB.prepare('SELECT testimony, consent_signature, identity, work FROM cases WHERE case_code = ?')
        .bind(code)
        .first<{ testimony: string; consent_signature: string; identity: string | null; work: string | null }>();
      if (!row) return c.json({ error: 'not_found' }, 404);
      if (row.work === work) {
        await c.env.DB.prepare('UPDATE cases SET work = ?, work_updated_at = ?, work_updated_by = ? WHERE case_code = ?')
          .bind(work, at, c.get('actor'), code)
          .run();
        await audit(c, 'save_work', code);
        return c.json({ workUpdatedAt: at, workUpdatedBy: c.get('actor') });
      }
      // Cases that predate the manifest table (and every intake since it exists) already carry revision 0;
      // for a case that has none yet, its next work save registers the current object set as revision 0 —
      // a registration of the stored bytes at that moment, whenever it happens.
      let objects;
      try {
        const { results: evidenceRows } = await c.env.DB.prepare('SELECT upload_id FROM evidence WHERE case_code = ?')
          .bind(code)
          .all<{ upload_id: string }>();
        objects = await collectManifestObjects(c.env, evidenceRows.map((e) => e.upload_id), {
          testimony: row.testimony,
          consent: row.consent_signature,
          identity: row.identity,
          work,
        });
      } catch (error) {
        // Stored objects unreadable: nothing is saved and nothing is registered (no partial revision).
        if (error instanceof ManifestError) return c.json({ error: error.reason }, 503);
        throw error;
      }
      const max = await c.env.DB.prepare('SELECT MAX(revision) AS r FROM case_manifests WHERE case_code = ?')
        .bind(code)
        .first<{ r: number | null }>();
      const revision = (max?.r ?? -1) + 1;
      const manifest = await buildCaseManifest({
        version: MANIFEST_PROTOCOL_VERSION,
        caseCode: code,
        revision,
        objects,
      });
      try {
        // The update guards on the work text this revision was built from, and the manifest insert follows
        // in the same transaction. A D1 batch runs every statement — an UPDATE that matched no rows is not
        // an error — so the insert is itself conditional on *this* update having taken: `changes()` is the
        // row count of the statement just before it in the batch, so it is 1 only when our own guarded
        // update matched. Testing the column's bytes alone is not enough: a writer that read the case before
        // a competing save of the same bytes committed, and read MAX(revision) after it, would find those
        // bytes in place and append a second revision for a save that changed nothing. A save that lost
        // the race therefore registers nothing: its next attempt re-reads (matching bytes become
        // bookkeeping), and one that keeps losing ends in a conflict nothing was written for. Two saves
        // that build the same revision number serialize: one commits it, and the other's update matches
        // nothing (or the unique (case_code, revision) rolls its batch back), so it re-reads and bookkeeps.
        const [updated] = await c.env.DB.batch([
          c.env.DB
            .prepare('UPDATE cases SET work = ?, work_updated_at = ?, work_updated_by = ? WHERE case_code = ? AND work IS ?')
            .bind(work, at, c.get('actor'), code, row.work),
          c.env.DB
            .prepare(
              `INSERT INTO case_manifests (case_code, revision, m, leaf, built_at, built_by)
               SELECT ?, ?, ?, ?, ?, ? FROM cases WHERE case_code = ? AND work = ? AND changes() = 1`,
            )
            .bind(code, revision, manifest.m, manifest.leafHex, at, c.get('actor'), code, work),
        ]);
        if (Number((updated as { meta?: { changes?: number } })?.meta?.changes ?? 0) !== 1) continue;
        await audit(c, 'save_work', code);
        return c.json({ workUpdatedAt: at, workUpdatedBy: c.get('actor') });
      } catch (error) {
        if (String(error).includes('case_manifests')) continue;
        throw error;
      }
    }
    return c.json({ error: 'work_changed' }, 409);
  });

  app.post('/api/cases/:code/status', async (c) => {
    const code = c.req.param('code');
    const parsed = SetStatusRequestSchema.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) return c.json({ error: 'invalid_status' }, 400);
    if (!(await caseExists(c, code))) return c.json({ error: 'not_found' }, 404);
    const at = now();
    const { status } = parsed.data;
    await c.env.DB.prepare('UPDATE cases SET status = ?, status_updated_at = ? WHERE case_code = ?').bind(status, at, code).run();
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
  registerOtsRoutes(app, audit);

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
