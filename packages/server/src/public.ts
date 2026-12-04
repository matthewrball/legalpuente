/**
 * Public ingestion API used by the PWA (docs/api/openapi.yaml), served on the PWA's own origin under /v1.
 * Receives only sealed boxes; the plaintext it handles is the idempotency key, upload ids and the confirmation
 * number, which is hashed before storage. There is no way to read a case back through this API: a confirmation
 * number only authorizes adding information to its case. At intake the server also hashes the exact stored
 * bytes of every sealed object into a private case manifest (A2) — a registration of ciphertext digests that
 * stays inside the system and changes nothing about what the API accepts or reveals.
 */
import {
  ConfirmationCheckSchema,
  MANIFEST_PROTOCOL_VERSION,
  SCHEMA_VERSION,
  SubmissionSchema,
  type ManifestObject,
  type Submission,
  type SubmissionReceipt,
} from '@legalpuente/schema';
import { Hono, type Context } from 'hono';
import { buildCaseManifest, collectManifestObjects, ManifestError } from './batch';
import { MAX_EVIDENCE_BYTES, now, type D1Database, type Env } from './env';
import { confirmationHash, newCaseCode } from './secret';

/**
 * Wrong confirmation numbers tolerated per hour across all clients, before every addition and check is refused
 * for the rest of the hour. Global on purpose: a per-client limit would need IP addresses, which we never store.
 * The cost is that an attacker can pause additions (never new cases) for everyone; guessing stays hopeless either
 * way (100 tries an hour against 80-bit numbers).
 */
export const WRONG_NUMBERS_PER_HOUR = 100;

/** D1 caps bound parameters per query at 100. */
const MAX_PARAMS = 100;

type PublicContext = Context<{ Bindings: Env }>;

interface CaseLink {
  case_code: string;
  received_at: string;
  confirmation_hash: string | null;
  appends_to: string | null;
}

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

  /** A new case. Its confirmation number, made on the device, is stored only as a hash. */
  app.post('/v1/submissions', async (c) => {
    const parsed = SubmissionSchema.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) return c.json({ error: 'invalid_submission' }, 400);
    const submission = parsed.data;
    const hash = await confirmationHash(submission.confirmationNumber);
    // A retry carries the same number; anything else under this id is not a retry.
    return insertCase(c, submission, { confirmationHash: hash, appendsTo: null }, (row) =>
      row.appends_to === null && row.confirmation_hash === hash,
    );
  });

  /** Does this number open a case for additions? Answers only yes (204) or no (404). */
  app.post('/v1/additions/check', async (c) => {
    const parsed = ConfirmationCheckSchema.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) return c.json({ error: 'invalid_number' }, 400);
    const opened = await openCase(c.env.DB, parsed.data.confirmationNumber);
    if (typeof opened !== 'string') return refuse(c, opened);
    return c.body(null, 204);
  });

  /**
   * Information added to a case already sent, authorized by that case's confirmation number. Stored as a new
   * sealed case linked to the original (`appends_to`); it cannot read, change or remove anything sent before.
   * Additions keep the original's number and get none of their own.
   */
  app.post('/v1/additions', async (c) => {
    const parsed = SubmissionSchema.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) return c.json({ error: 'invalid_submission' }, 400);
    const submission = parsed.data;
    const original = await openCase(c.env.DB, submission.confirmationNumber);
    if (typeof original !== 'string') return refuse(c, original);
    return insertCase(c, submission, { confirmationHash: null, appendsTo: original }, (row) => row.appends_to === original);
  });

  app.notFound((c) => c.json({ error: 'not_found' }, 404));
  return app;
}

/** Case code the number opens, or why not. Every wrong number counts toward WRONG_NUMBERS_PER_HOUR. */
async function openCase(db: D1Database, number: string): Promise<string | 404 | 429> {
  const hourAgo = new Date(Date.now() - 3_600_000).toISOString();
  const failures = await db
    .prepare('SELECT COUNT(*) AS n FROM confirmation_failures WHERE at > ?')
    .bind(hourAgo)
    .first<{ n: number }>();
  if ((failures?.n ?? 0) >= WRONG_NUMBERS_PER_HOUR) return 429;
  const row = await db
    .prepare('SELECT case_code FROM cases WHERE confirmation_hash = ? AND appends_to IS NULL')
    .bind(await confirmationHash(number))
    .first<{ case_code: string }>();
  if (row) return row.case_code;
  await db.batch([
    db.prepare('INSERT INTO confirmation_failures (at) VALUES (?)').bind(now()),
    db.prepare('DELETE FROM confirmation_failures WHERE at < ?').bind(hourAgo),
  ]);
  return 404;
}

function refuse(c: PublicContext, status: 404 | 429) {
  return status === 429 ? c.json({ error: 'too_many_attempts' }, 429) : c.json({ error: 'not_found' }, 404);
}

/**
 * Store a sealed submission, link its evidence, and register the case's first manifest, in one transaction.
 * `isRetry` decides whether an existing row with the same clientSubmissionId is this same submission sent
 * again (same receipt) or a conflict; a retried submission never rebuilds the manifest (nothing changed).
 */
async function insertCase(
  c: PublicContext,
  submission: Submission,
  link: { confirmationHash: string | null; appendsTo: string | null },
  isRetry: (row: CaseLink) => boolean,
) {
  const db = c.env.DB;
  const replay = async () => {
    const row = await db
      .prepare('SELECT case_code, received_at, confirmation_hash, appends_to FROM cases WHERE client_submission_id = ?')
      .bind(submission.clientSubmissionId)
      .first<CaseLink>();
    if (!row) return null;
    if (!isRetry(row)) return c.json({ error: 'conflict' }, 409);
    const receipt: SubmissionReceipt = { caseCode: row.case_code, receivedAt: row.received_at };
    return c.json(receipt, 200);
  };

  const replayed = await replay();
  if (replayed) return replayed;

  const uploadIds = [...new Set(submission.evidenceUploadIds)];
  if (uploadIds.length !== submission.evidenceUploadIds.length) return c.json({ error: 'duplicate_evidence' }, 400);
  for (let i = 0; i < uploadIds.length; i += MAX_PARAMS) {
    const chunk = uploadIds.slice(i, i + MAX_PARAMS);
    const { results } = await db
      .prepare(`SELECT upload_id FROM evidence WHERE case_code IS NULL AND upload_id IN (${chunk.map(() => '?').join(', ')})`)
      .bind(...chunk)
      .all();
    if (results.length !== chunk.length) return c.json({ error: 'unknown_evidence' }, 400);
  }

  const receivedAt = now();
  // The case's first manifest (A2): hash the exact stored bytes of every sealed object — the R2 evidence
  // objects and the sealed-column text exactly as the row will store it — and register the digests in the
  // same transaction as the case itself. A client-provided hash proves nothing, so nothing here is trusted
  // from the request but the sealed bytes we already hold. If the stored objects cannot all be read, nothing
  // is stored (503): a manifest can never list less than every sealed object the case has, so the phone
  // simply retries. Every digest stays private until the batch record and its stamp digest D exist.
  const sealedText = {
    testimony: JSON.stringify(submission.testimony),
    consent: JSON.stringify(submission.consentSignature),
    identity: submission.identity ? JSON.stringify(submission.identity) : null,
  };
  let objects: ManifestObject[];
  try {
    objects = await collectManifestObjects(c.env, uploadIds, sealedText);
  } catch (error) {
    if (error instanceof ManifestError) return c.json({ error: error.reason }, 503);
    throw error;
  }
  for (let attempt = 0; attempt < 5; attempt++) {
    const caseCode = newCaseCode();
    const manifest = await buildCaseManifest({
      version: MANIFEST_PROTOCOL_VERSION,
      caseCode,
      revision: 0,
      objects,
    });
    const statements = [
      db
        .prepare(
          `INSERT INTO cases (case_code, client_submission_id, received_at, schema_version, testimony, consent_signature,
             identity, confirmation_hash, appends_to, status, status_updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'received', ?)`,
        )
        .bind(
          caseCode,
          submission.clientSubmissionId,
          receivedAt,
          SCHEMA_VERSION,
          sealedText.testimony,
          sealedText.consent,
          sealedText.identity,
          link.confirmationHash,
          link.appendsTo,
          receivedAt,
        ),
      ...uploadIds.map((id) =>
        db.prepare('UPDATE evidence SET case_code = ? WHERE upload_id = ? AND case_code IS NULL').bind(caseCode, id),
      ),
      db
        .prepare('INSERT INTO case_manifests (case_code, revision, m, leaf, built_at) VALUES (?, 0, ?, ?, ?)')
        .bind(caseCode, manifest.m, manifest.leafHex, receivedAt),
    ];
    try {
      await db.batch(statements);
      const receipt: SubmissionReceipt = { caseCode, receivedAt };
      return c.json(receipt, 201);
    } catch (error) {
      const message = String(error);
      if (message.includes('cases.client_submission_id')) {
        const raced = await replay();
        if (raced) return raced;
      }
      // 2^-80 per pair: a device that reuses a number is broken, not unlucky.
      if (message.includes('cases.confirmation_hash')) return c.json({ error: 'conflict' }, 409);
      if (!message.includes('cases.case_code')) throw error;
    }
  }
  return c.json({ error: 'try_again' }, 503);
}
