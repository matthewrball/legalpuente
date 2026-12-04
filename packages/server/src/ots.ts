/**
 * OpenTimestamps integration (L2/L3 of the OTS design). The batch digest D arrives here as an opaque 32-byte
 * input (64 lowercase hex) — and stays one: nothing in this layer ever looks inside D or cares what it
 * covers. Since A3 the daily close (src/close.ts) is what computes it, over the case manifests' batch tree;
 * D-is-input survives that flip as a layer rule (R1), not a silence rule. The proof bytes in R2
 * (ots/{batch_id}.ots) are the truth; the D1 state is only a guarded one-way index over inspect(proof) and
 * may lag it, always in the conservative direction. There is no 'verified' state: 'attested' means the
 * stored proof bytes contain a Bitcoin attestation claim, nothing more.
 *
 * Scheduling (D2c) is a cron Worker that calls runOtsUpgrades() below and, once a day at 04:00 UTC,
 * closeBatch() (src/close.ts) with the same D1/R2 bindings; staff can also drive one batch by hand.
 * Everyone behind Access may register and upgrade (D4a), audited like every other action; the cron loop
 * and the daily close have no HTTP actor, so neither writes audit rows — the close registers Ds under its
 * own machine identity (registered_by), and its failures and heartbeats are ots_attempts / ots_runs rows.
 * Proof storage reuses the EVIDENCE bucket under an ots/ prefix (D5a); that prefix is retained when
 * evidence follows its retention policy, because other cases' inclusion paths can pass through shared
 * tree material.
 */
import { createOtsAdapter, inspectOtsProof, OtsError } from '@legalpuente/ots';
import type { Hono } from 'hono';
import type { AdminEnv, Audit } from './admin';
import type { Env } from './env';

export type { Env } from './env';

/** Only failures and delays are rows (R5): a success is what state, submitted_at and the R2 bytes say. */
type OtsAttemptKind = 'submit' | 'upgrade';
type OtsBatchState = 'registered' | 'pending' | 'attested';

/**
 * One row of `ots_batches`. Also the value the daily close (src/close.ts) works with: it follows
 * the same registration contract, then calls `submitBatch`: the machine caller D-C was flipped (at A3,
 * by decision) to allow, under its own identity in `registered_by` — never in the audit log.
 */
export interface OtsBatchRow {
  batch_id: string;
  digest: string;
  state: OtsBatchState;
  nonce: unknown;
  registered_at: string;
  registered_by: string;
  submitted_at: string | null;
  updated_at: string;
  next_try_at: string | null;
  backoff_ms: number | null;
  claimed_until: string | null;
}

interface OtsAttemptRow {
  batch_id: string;
  kind: OtsAttemptKind;
  at: string;
  calendar: string;
  code: string;
}

/** Server-local contract (D3a): these stay out of the shared schema package until the portal consumes them. */
type OtsFailure = { readonly calendar: string; readonly code: string };
interface OtsBatchResponse {
  batchId: string;
  digest: string;
  state: OtsBatchState;
  submittedAt: string | null;
  updatedAt: string;
  errors: readonly OtsFailure[];
}

const DIGEST = /^[0-9a-f]{64}$/;
const PROOF_KEY = (batchId: string) => `ots/${batchId}.ots`;
/** How many batches the list endpoint covers, and how many of each one's recent attempts it shows. */
const LIST_BATCHES = 50;
const LIST_ATTEMPTS = 3;

/** The configured calendar allowlist, or null while the secret is unset (R8: everything answers 503). */
export function parseCalendars(env: Env): string[] | null {
  if (!env.OTS_CALENDARS) return null;
  return env.OTS_CALENDARS.split(',').map((value) => value.trim()).filter(Boolean);
}

/** D1's JSON results use number arrays for BLOBs; node:sqlite uses Uint8Array. Never coerce bad bytes. */
function asBytes(value: unknown): Uint8Array<ArrayBuffer> {
  if (value instanceof Uint8Array) return new Uint8Array(value);
  if (value instanceof ArrayBuffer) return new Uint8Array(value);
  if (Array.isArray(value) && value.every((byte) => Number.isInteger(byte) && byte >= 0 && byte <= 255)) {
    return Uint8Array.from(value);
  }
  throw new OtsError('invalid_proof');
}

function unhex(value: string): Uint8Array<ArrayBuffer> {
  return Uint8Array.from(value.match(/../g)!, (byte) => parseInt(byte, 16));
}

function equalBytes(a: Uint8Array, b: Uint8Array): boolean {
  return a.length === b.length && a.every((value, index) => value === b[index]);
}

/** A calendar's 404 on an upgrade GET: waiting, not failure. Waiting never backs a batch off. */
const isWaiting = (error: OtsFailure) => error.code === 'not_found';

/** Real errors double from one hour up to a day; a clean or waiting attempt keeps the hourly rhythm. */
const nextBackoff = (previous: number | null) => Math.min((previous ?? 1_800_000) * 2, 86_400_000);

/** Both D1 and the node:sqlite fake report changed rows as meta.changes. */
function changed(result: unknown): number {
  return Number((result as { meta?: { changes?: number } })?.meta?.changes ?? 0);
}

/**
 * The per-batch claim, the only door into an upgrade (the R2 second-writer guard): whichever writer wins it
 * owns the batch until it finishes or its claim goes stale; a lost claim means another writer (cron run or
 * staff request) is mid-upgrade, and the caller steps aside instead of racing it.
 */
async function claimForUpgrade(env: Env, batchId: string, at = Date.now()): Promise<boolean> {
  const until = new Date(at + 120_000).toISOString();
  const result = await env.DB.prepare(
    "UPDATE ots_batches SET claimed_until = ? WHERE batch_id = ? AND state <> 'registered' AND (claimed_until IS NULL OR claimed_until < ?)",
  )
    .bind(until, batchId, new Date(at).toISOString())
    .run();
  return changed(result) > 0;
}

async function releaseClaim(env: Env, batchId: string): Promise<void> {
  await env.DB.prepare('UPDATE ots_batches SET claimed_until = NULL WHERE batch_id = ?').bind(batchId).run().catch(() => {});
}

/** State is derived from the proof bytes we are about to store (R2), never from a calendar's word alone. */
function stateFromProof(digest: Uint8Array, proof: Uint8Array): OtsBatchState | null {
  const status = inspectOtsProof(digest, proof).status;
  if (status === 'bitcoin_attestation_present') return 'attested';
  if (status === 'pending') return 'pending';
  return null; // No supported attestation: nothing the state machine can honestly say.
}

async function getProof(env: Env, batchId: string): Promise<Uint8Array | null> {
  const object = await env.EVIDENCE?.get(PROOF_KEY(batchId));
  return object ? new Uint8Array(await new Response(object.body).arrayBuffer()) : null;
}

async function recordFailures(
  env: Env,
  batchId: string,
  kind: OtsAttemptKind,
  errors: readonly OtsFailure[],
  at: string,
): Promise<void> {
  for (const error of errors) {
    await env.DB.prepare('INSERT INTO ots_attempts (batch_id, kind, at, calendar, code) VALUES (?, ?, ?, ?, ?)')
      .bind(batchId, kind, at, error.calendar, error.code)
      .run();
  }
}

/**
 * Register a digest (or find its existing batch) without any network access. The nonce is committed to D1 here,
 * before the first network byte, so every later attempt on this batch blinds D the same way (R3); re-registering
 * the same digest resumes (no accepted proof yet) or replays (proof exists) instead of submitting a second
 * blinded commitment of the same batch (R7). Called by the admin route (audited, staff actor).
 * The daily close writes the same row contract in its own atomic close transaction, so a
 * committed signed record can never be stranded without its D and nonce in this registry.
 */
export async function registerBatch(env: Env, digest: string, actor: string, at: string): Promise<{ row: OtsBatchRow; created: boolean }> {
  for (let attempt = 0; attempt < 5; attempt++) {
    const batchId = crypto.randomUUID();
    const nonce = crypto.getRandomValues(new Uint8Array(32));
    try {
      await env.DB.prepare(
        'INSERT INTO ots_batches (batch_id, digest, state, nonce, registered_at, registered_by, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
      )
        .bind(batchId, digest, 'registered', nonce, at, actor, at)
        .run();
      const row = await loadBatch(env, batchId);
      return { row: row!, created: true };
    } catch (error) {
      const message = String(error);
      if (message.includes('ots_batches.batch_id')) continue; // 2^-122 per pair; retry with a new id.
      if (message.includes('ots_batches.digest')) {
        const row = await loadBatchByDigest(env, digest);
        if (row) return { row, created: false };
      }
      throw error;
    }
  }
  throw new Error('batch_id collision');
}

async function loadBatch(env: Env, batchId: string): Promise<OtsBatchRow | null> {
  return env.DB.prepare('SELECT * FROM ots_batches WHERE batch_id = ?').bind(batchId).first<OtsBatchRow>();
}

/** Also used after the daily close atomically commits its record and OTS registration. */
export async function loadBatchByDigest(env: Env, digest: string): Promise<OtsBatchRow | null> {
  return env.DB.prepare('SELECT * FROM ots_batches WHERE digest = ?').bind(digest).first<OtsBatchRow>();
}

/**
 * Submit one registered batch: blinded SHA-256(D || nonce) to every configured calendar. Write order is R2
 * first, then the guarded D1 advance (crash matrix): a crash in between leaves D1 'registered' and an orphan
 * proof at the exact key a resume overwrites. Partial calendar failures are returned with the proof, never
 * rewritten into history; a total outage leaves the batch 'registered' with the reasons in ots_attempts.
 * Also called by the daily close (close.ts) right after it registers D.
 */
export async function submitBatch(env: Env, calendars: string[], row: OtsBatchRow): Promise<OtsBatchResponse> {
  const digest = unhex(row.digest);
  const adapter = createOtsAdapter({ calendars });
  const result = await adapter.submit({ digest, nonce: asBytes(row.nonce) });
  const at = new Date().toISOString();
  await recordFailures(env, row.batch_id, 'submit', result.errors, at);
  if (!result.proof) {
    await env.DB.prepare('UPDATE ots_batches SET updated_at = ? WHERE batch_id = ?').bind(at, row.batch_id).run();
    return { batchId: row.batch_id, digest: row.digest, state: 'registered', submittedAt: null, updatedAt: at, errors: result.errors };
  }
  const state = stateFromProof(digest, result.proof);
  await env.EVIDENCE!.put(PROOF_KEY(row.batch_id), result.proof.buffer as ArrayBuffer);
  if (state) {
    // Guarded one-way advance (R2): D1 only ever reaches what the stored bytes prove, and never regresses.
    await env.DB.prepare(
      "UPDATE ots_batches SET state = ?, submitted_at = COALESCE(submitted_at, ?), updated_at = ? WHERE batch_id = ? AND state = 'registered'",
    )
      .bind(state, at, at, row.batch_id)
      .run();
  }
  return { batchId: row.batch_id, digest: row.digest, state: state ?? 'registered', submittedAt: state ? at : null, updatedAt: at, errors: result.errors };
}

/**
 * Upgrade one claimed batch: query its still-pending calendar paths and merge the responses into the stored
 * proof. The adapter never mutates the caller's proof on failure and never removes earlier pending paths, so
 * a failed or lost upgrade only delays (R7); an attestation claim in the proof advances D1 to 'attested' — a
 * claim, not a verification (R4). Real failures back off (an hour to a day); waiting (a calendar 404) never
 * does. The claim is always released, so a crashed writer's stale claim is the only thing left behind.
 */
async function upgradeBatch(env: Env, calendars: string[], row: OtsBatchRow): Promise<OtsBatchResponse> {
  try {
    const digest = unhex(row.digest);
    const stored = await getProof(env, row.batch_id);
    if (!stored) return { batchId: row.batch_id, digest: row.digest, state: row.state, submittedAt: row.submitted_at, updatedAt: row.updated_at, errors: [] };
    const adapter = createOtsAdapter({ calendars });
    const result = await adapter.upgrade(digest, stored);
    const proof = result.proof ?? stored;
    const at = new Date().toISOString();
    await recordFailures(env, row.batch_id, 'upgrade', result.errors, at);
    const failures = result.errors.filter((error) => !isWaiting(error));
    const backoffMs = failures.length ? nextBackoff(row.backoff_ms) : 0;
    const nextTryAt = new Date(Date.now() + backoffMs).toISOString();
    if (equalBytes(stored, proof)) {
      await env.DB.prepare('UPDATE ots_batches SET updated_at = ?, backoff_ms = ?, next_try_at = ? WHERE batch_id = ?')
        .bind(at, backoffMs || null, nextTryAt, row.batch_id)
        .run();
      return { batchId: row.batch_id, digest: row.digest, state: row.state, submittedAt: row.submitted_at, updatedAt: at, errors: result.errors };
    }
    const state = stateFromProof(digest, proof);
    await env.EVIDENCE!.put(PROOF_KEY(row.batch_id), proof.buffer as ArrayBuffer);
    if (state === 'attested') {
      await env.DB.prepare(
        "UPDATE ots_batches SET state = 'attested', updated_at = ?, backoff_ms = ?, next_try_at = ? WHERE batch_id = ? AND state = 'pending'",
      )
        .bind(at, backoffMs || null, nextTryAt, row.batch_id)
        .run();
    } else {
      await env.DB.prepare('UPDATE ots_batches SET updated_at = ?, backoff_ms = ?, next_try_at = ? WHERE batch_id = ?')
        .bind(at, backoffMs || null, nextTryAt, row.batch_id)
        .run();
    }
    return { batchId: row.batch_id, digest: row.digest, state: state === 'attested' ? 'attested' : row.state, submittedAt: row.submitted_at, updatedAt: at, errors: result.errors };
  } finally {
    await releaseClaim(env, row.batch_id);
  }
}

/** One cron invocation — the upgrade loop's or the daily close's (both write no audit rows). */
export interface OtsRunRow {
  at: string;
  upgraded: number;
  failed: number;
  busy: number;
  stuck_registered: number;
  reason?: string;
}

export async function writeRun(env: Env, run: OtsRunRow): Promise<void> {
  await env.DB.prepare('INSERT INTO ots_runs (at, upgraded, failed, busy, stuck_registered, reason) VALUES (?, ?, ?, ?, ?, ?)')
    .bind(run.at, run.upgraded, run.failed, run.busy, run.stuck_registered, run.reason ?? null)
    .run()
    .catch(() => {});
  await env.DB.prepare('DELETE FROM ots_runs WHERE at < ?').bind(new Date(Date.now() - 7 * 86_400_000).toISOString()).run().catch(() => {});
}

/** Failures are data, not an ever-growing pile: keep the most recent attempts per batch. */
async function pruneAttempts(env: Env, batchId: string, keep = 100): Promise<void> {
  await env.DB.prepare(
    'DELETE FROM ots_attempts WHERE batch_id = ? AND id NOT IN (SELECT id FROM ots_attempts WHERE batch_id = ? ORDER BY id DESC LIMIT ?)',
  )
    .bind(batchId, batchId, keep)
    .run()
    .catch(() => {});
}

/**
 * Cron seam (D2c): upgrade pending batches, oldest attempt first, until the limit or the deadline. Called by
 * the upgrade Worker with the same D1/R2 bindings (no HTTP, no actor: ots_attempts failures and one ots_runs
 * row per invocation are its record). 'attested' is terminal for the loop — its proof holds its attestation
 * claim, and re-polling it forever would only grow failure rows. The loop still never submits (D-C, flipped
 * at A3 by decision): the one machine that registers Ds and submits their blinded commitments is the daily
 * close (close.ts); this loop only ever upgrades, so a D left 'registered' by a close-time submit outage
 * still waits for a staff resume, counted in the heartbeat row.
 */
export async function runOtsUpgrades(
  env: Env,
  limit = 10,
  deadlineMs = 25_000,
): Promise<{ upgraded: number; failed: number; busy: number; stuckRegistered: number; reason?: string }> {
  const calendars = parseCalendars(env);
  const writeReason = async (reason: string) => {
    await writeRun(env, { at: new Date().toISOString(), upgraded: 0, failed: 0, busy: 0, stuck_registered: 0, reason });
    return { upgraded: 0, failed: 0, busy: 0, stuckRegistered: 0, reason };
  };
  if (!calendars) return writeReason('ots_unavailable');
  if (!env.EVIDENCE) return writeReason('evidence_storage_unavailable');
  const runEnd = Date.now() + deadlineMs;
  const at = new Date().toISOString();
  const stuck = await env.DB.prepare("SELECT COUNT(*) AS n FROM ots_batches WHERE state = 'registered' AND updated_at < ?")
    .bind(new Date(Date.now() - 3_600_000).toISOString())
    .first<{ n: number }>();
  const { results } = await env.DB.prepare(
    "SELECT * FROM ots_batches WHERE state = 'pending' AND (next_try_at IS NULL OR next_try_at <= ?) ORDER BY updated_at ASC LIMIT ?",
  )
    .bind(at, limit)
    .all<OtsBatchRow>();
  let upgraded = 0;
  let failed = 0;
  let busy = 0;
  for (const row of results) {
    if (Date.now() > runEnd) break;
    if (!(await claimForUpgrade(env, row.batch_id))) {
      busy++;
      continue;
    }
    try {
      const result = await upgradeBatch(env, calendars, row);
      result.errors.some((error) => !isWaiting(error)) ? failed++ : upgraded++;
    } catch (error) {
      failed++;
      const code = error instanceof OtsError ? error.code : 'internal';
      await recordFailures(env, row.batch_id, 'upgrade', [{ calendar: '-', code }], new Date().toISOString()).catch(() => {});
      await env.DB.prepare('UPDATE ots_batches SET backoff_ms = ?, next_try_at = ? WHERE batch_id = ?')
        .bind(nextBackoff(row.backoff_ms), new Date(Date.now() + nextBackoff(row.backoff_ms)).toISOString(), row.batch_id)
        .run()
        .catch(() => {});
      await releaseClaim(env, row.batch_id);
    }
    await pruneAttempts(env, row.batch_id);
  }
  await writeRun(env, { at, upgraded, failed, busy, stuck_registered: stuck?.n ?? 0 });
  return { upgraded, failed, busy, stuckRegistered: stuck?.n ?? 0 };
}


/** Admin routes (D4a: everyone behind Access, audited). Response types stay server-local (D3a). */
export function registerOtsRoutes(app: Hono<AdminEnv>, audit: Audit) {
  app.get('/api/ots/batches', async (c) => {
    const { results } = await c.env.DB.prepare('SELECT * FROM ots_batches ORDER BY updated_at DESC LIMIT ?')
      .bind(LIST_BATCHES)
      .all<OtsBatchRow>();
    const ids = results.map((row) => row.batch_id);
    const attempts = new Map<string, OtsAttemptRow[]>();
    if (ids.length) {
      const { results: rows } = await c.env.DB.prepare(
        `SELECT batch_id, kind, at, calendar, code FROM ots_attempts WHERE batch_id IN (${ids.map(() => '?').join(', ')}) ORDER BY id DESC LIMIT ?`,
      )
        .bind(...ids, LIST_BATCHES * LIST_ATTEMPTS)
        .all<OtsAttemptRow>();
      for (const row of rows) {
        const list = attempts.get(row.batch_id) ?? [];
        if (list.length < LIST_ATTEMPTS) list.push(row);
        attempts.set(row.batch_id, list);
      }
    }
    const lastRun = await c.env.DB.prepare(
      'SELECT at, upgraded, failed, busy, stuck_registered, reason FROM ots_runs ORDER BY at DESC LIMIT 1',
    ).first<OtsRunRow>();
    return c.json({
      batches: results.map((row) => ({
        batchId: row.batch_id,
        digest: row.digest,
        state: row.state,
        registeredAt: row.registered_at,
        registeredBy: row.registered_by,
        submittedAt: row.submitted_at,
        updatedAt: row.updated_at,
        attempts: (attempts.get(row.batch_id) ?? []).map((row2) => ({ kind: row2.kind, at: row2.at, calendar: row2.calendar, code: row2.code })),
      })),
      // The cron Worker's heartbeat (D-D): a dead Worker is a stopped clock here, a misconfigured one a reason.
      lastRun: lastRun ? { at: lastRun.at, upgraded: lastRun.upgraded, failed: lastRun.failed, busy: lastRun.busy, stuckRegistered: lastRun.stuck_registered, reason: lastRun.reason ?? null } : null,
    });
  });

  app.post('/api/ots/batches', async (c) => {
    if (!c.env.EVIDENCE) return c.json({ error: 'evidence_storage_unavailable' }, 503);
    const calendars = parseCalendars(c.env);
    if (!calendars) return c.json({ error: 'ots_unavailable' }, 503);
    const body = await c.req.json().catch(() => null);
    const digest = typeof body === 'object' && body !== null && 'digest' in body ? String((body as { digest: unknown }).digest) : '';
    if (!DIGEST.test(digest)) return c.json({ error: 'invalid_digest' }, 400);
    const at = new Date().toISOString();
    const { row, created } = await registerBatch(c.env, digest, c.get('actor'), at);
    await audit(c, 'register_ots_batch', null, row.batch_id);
    if (row.state !== 'registered') {
      // Replay (R7): a proof exists for this digest; return it without any network access.
      return c.json({ batchId: row.batch_id, digest: row.digest, state: row.state, submittedAt: row.submitted_at, updatedAt: row.updated_at, errors: [] }, 200);
    }
    const result = await submitBatch(c.env, calendars, row);
    return c.json(result, created ? 201 : 200);
  });

  app.post('/api/ots/batches/:batchId/upgrade', async (c) => {
    if (!c.env.EVIDENCE) return c.json({ error: 'evidence_storage_unavailable' }, 503);
    const calendars = parseCalendars(c.env);
    if (!calendars) return c.json({ error: 'ots_unavailable' }, 503);
    const row = await loadBatch(c.env, c.req.param('batchId'));
    if (!row) return c.json({ error: 'not_found' }, 404);
    // Upgrade edges exist only from a non-registered node: nothing to upgrade until a proof was accepted.
    if (row.state === 'registered') return c.json({ error: 'not_submitted' }, 409);
    // The claim is the only door into an upgrade: a cron run or another request mid-upgrade owns the batch.
    if (!(await claimForUpgrade(c.env, row.batch_id))) return c.json({ error: 'batch_busy' }, 409);
    await audit(c, 'upgrade_ots_batch', null, row.batch_id);
    return c.json(await upgradeBatch(c.env, calendars, row));
  });

  app.get('/api/ots/batches/:batchId/proof', async (c) => {
    if (!c.env.EVIDENCE) return c.json({ error: 'evidence_storage_unavailable' }, 503);
    const row = await loadBatch(c.env, c.req.param('batchId'));
    if (!row || row.state === 'registered') return c.json({ error: 'not_found' }, 404);
    const proof = await getProof(c.env, row.batch_id);
    if (!proof) return c.json({ error: 'not_found' }, 404);
    await audit(c, 'download_ots_proof', null, row.batch_id);
    return new Response(proof.buffer as ArrayBuffer, {
      headers: { 'content-type': 'application/octet-stream', 'cache-control': 'no-store' },
    });
  });
}
