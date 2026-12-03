/**
 * Public ingestion API used by the PWA (docs/api/openapi.yaml), served on the PWA's own origin under /v1.
 * Receives only sealed boxes; the plaintext it handles is the idempotency key, upload ids, the push endpoint
 * and the status secret, which is hashed before storage.
 */
import { SCHEMA_VERSION, SubmissionSchema, type CaseStatus, type SubmissionReceipt } from '@legalpuente/schema';
import { Hono } from 'hono';
import { MAX_EVIDENCE_BYTES, now, type D1Database, type Env } from './env';
import { burnSecretCheck, CASE_CODE, hashSecret, newCaseCode, verifySecret } from './secret';

const STATUS_FAILURES_PER_HOUR = 10;

export function createPublicApp() {
  const app = new Hono<{ Bindings: Env }>();

  app.use('*', async (c, next) => {
    await next();
    c.header('cache-control', 'no-store');
    c.header('referrer-policy', 'no-referrer');
  });

  app.post('/v1/evidence', async (c) => {
    if (!c.env.EVIDENCE) return c.json({ error: 'evidence_storage_unavailable' }, 503);
    const declared = Number(c.req.header('content-length'));
    if (declared > MAX_EVIDENCE_BYTES) return c.json({ error: 'too_large' }, 413);
    const body = await c.req.arrayBuffer();
    if (body.byteLength === 0) return c.json({ error: 'empty' }, 400);
    if (body.byteLength > MAX_EVIDENCE_BYTES) return c.json({ error: 'too_large' }, 413);
    const uploadId = crypto.randomUUID();
    await c.env.EVIDENCE.put(`evidence/${uploadId}`, body);
    await c.env.DB.prepare('INSERT INTO evidence (upload_id, size, uploaded_at) VALUES (?, ?, ?)')
      .bind(uploadId, body.byteLength, now())
      .run();
    return c.json({ uploadId }, 201);
  });

  app.post('/v1/submissions', async (c) => {
    const parsed = SubmissionSchema.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) return c.json({ error: 'invalid_submission' }, 400);
    const submission = parsed.data;
    const db = c.env.DB;

    const existing = await receiptFor(db, submission.clientSubmissionId);
    if (existing) return c.json(existing, 200);

    const uploadIds = [...new Set(submission.evidenceUploadIds)];
    if (uploadIds.length !== submission.evidenceUploadIds.length) return c.json({ error: 'duplicate_evidence' }, 400);
    if (uploadIds.length) {
      const marks = uploadIds.map(() => '?').join(', ');
      const { results } = await db
        .prepare(`SELECT upload_id FROM evidence WHERE case_code IS NULL AND upload_id IN (${marks})`)
        .bind(...uploadIds)
        .all();
      if (results.length !== uploadIds.length) return c.json({ error: 'unknown_evidence' }, 400);
    }

    const secretHash = await hashSecret(submission.statusSecret);
    const receivedAt = now();
    for (let attempt = 0; attempt < 5; attempt++) {
      const caseCode = newCaseCode();
      const statements = [
        db
          .prepare(
            `INSERT INTO cases (case_code, client_submission_id, received_at, schema_version, testimony, consent_signature,
               identity, push, secret_hash, status, status_updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'received', ?)`,
          )
          .bind(
            caseCode,
            submission.clientSubmissionId,
            receivedAt,
            SCHEMA_VERSION,
            JSON.stringify(submission.testimony),
            JSON.stringify(submission.consentSignature),
            submission.identity ? JSON.stringify(submission.identity) : null,
            submission.push ? JSON.stringify(submission.push) : null,
            secretHash,
            receivedAt,
          ),
        ...uploadIds.map((id) =>
          db.prepare('UPDATE evidence SET case_code = ? WHERE upload_id = ? AND case_code IS NULL').bind(caseCode, id),
        ),
      ];
      try {
        await db.batch(statements);
        const receipt: SubmissionReceipt = { caseCode, receivedAt };
        return c.json(receipt, 201);
      } catch (error) {
        const message = String(error);
        if (message.includes('cases.client_submission_id')) {
          const raced = await receiptFor(db, submission.clientSubmissionId);
          if (raced) return c.json(raced, 200);
        }
        if (!message.includes('cases.case_code')) throw error;
      }
    }
    return c.json({ error: 'try_again' }, 503);
  });

  app.get('/v1/cases/:code/status', async (c) => {
    const code = c.req.param('code').toUpperCase();
    const secret = c.req.header('x-case-secret') ?? '';
    const notFound = () => c.json({ error: 'not_found' }, 404);
    if (!CASE_CODE.test(code) || secret.length > 200) return notFound();
    const db = c.env.DB;

    const hourAgo = new Date(Date.now() - 3_600_000).toISOString();
    const failures = await db
      .prepare('SELECT COUNT(*) AS n FROM status_failures WHERE case_code = ? AND at > ?')
      .bind(code, hourAgo)
      .first<{ n: number }>();
    if ((failures?.n ?? 0) >= STATUS_FAILURES_PER_HOUR) return c.json({ error: 'too_many_attempts' }, 429);

    const row = await db
      .prepare('SELECT status, status_updated_at, secret_hash FROM cases WHERE case_code = ?')
      .bind(code)
      .first<{ status: CaseStatus['status']; status_updated_at: string; secret_hash: string }>();
    const ok = row ? await verifySecret(secret, row.secret_hash) : await burnSecretCheck(secret);
    if (!row || !ok) {
      await db.batch([
        db.prepare('INSERT INTO status_failures (case_code, at) VALUES (?, ?)').bind(code, now()),
        db.prepare('DELETE FROM status_failures WHERE at < ?').bind(hourAgo),
      ]);
      return notFound();
    }

    const { results } = await db
      .prepare('SELECT at, body FROM messages WHERE case_code = ? ORDER BY id')
      .bind(code)
      .all<{ at: string; body: string }>();
    const status: CaseStatus = {
      caseCode: code,
      status: row.status,
      updatedAt: row.status_updated_at,
      messages: results.map((m) => ({ at: m.at, body: m.body })),
    };
    return c.json(status);
  });

  app.notFound((c) => c.json({ error: 'not_found' }, 404));
  return app;
}

async function receiptFor(db: D1Database, clientSubmissionId: string): Promise<SubmissionReceipt | null> {
  const row = await db
    .prepare('SELECT case_code, received_at FROM cases WHERE client_submission_id = ?')
    .bind(clientSubmissionId)
    .first<{ case_code: string; received_at: string }>();
  return row ? { caseCode: row.case_code, receivedAt: row.received_at } : null;
}
