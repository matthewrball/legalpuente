/**
 * The daily close (A3 of the evidence-verifiability proposal, docs/evidence-verifiability): the step that
 * finally computes D. At the fixed daily cutoff (04:00 UTC, one batch per UTC-calendar-date slot) the close
 * freezes the day's leaf set — every case manifest revision not yet in a batch, in registration order —
 * builds the RFC 6962 tree over it (an empty batch has root H(empty) and closes like any other), and signs
 * the batch record R, a canonical record containing protocol version, log ID, signing key ID, batch number,
 * scheduled UTC slot, leaf count, root, and the previous batch record's D (null for genesis); batch numbers
 * advance by one and leaf order is fixed at closure. Over the exact canonical record bytes:
 *
 *   s = Ed25519.Sign(sk, UTF8("legalpuente/batch/v1") || 0x00 || R)   (domain-separated from every other
 *       use of the custodian key), and
 *   D = H(R || s), over the raw 64-byte signature.
 *
 * A signed record is a custody claim over a tree root — a batch tree over digests of stored ciphertext,
 * never anything about a plaintext — and nothing anywhere is 'verified'. The signing key is the Worker
 * secret OTS_BATCH_SIGNING (an Ed25519 private JWK and its kid); rotation is a new key and a new kid, and
 * old records keep the keyId that actually signed them. The key custody itself is the proposal's open
 * decision 1 and is not answered here.
 *
 * The close is the D-C flip, by explicit decision: the one machine that registers Ds. It calls the OTS
 * layer (ots.ts) exactly as a staff registration would — D as an opaque input (R1), nonce committed before
 * the first network byte (R3), only the blinded commitment ever leaves (R2) — under its own machine
 * identity in registered_by, never in the audit log (no HTTP actor, like the upgrade loop). It also never
 * anchors anything until the secrets are deliberately set (R8): without OTS_BATCH_SIGNING each close
 * records one ots_runs row with reason 'batch_signing_unavailable' and nothing is closed; without
 * OTS_CALENDARS, reason 'ots_unavailable' and nothing is closed (there is nothing honest a signed but
 * forever-unregisterable record would add). A close-time submit outage is the honest middle: the record
 * exists, D is registered, the failures are rows (R5) and D waits 'registered' for a staff resume. The record,
 * leaf markings and registration (including the nonce) commit in one transaction before submission.
 */
import {
  BATCH_LOG_ID,
  BATCH_PROTOCOL_VERSION,
  BATCH_SHA256,
  BATCH_SIGNATURE_CONTEXT,
  BATCH_SLOT,
  type BatchRecord,
} from '@legalpuente/schema/batch';
import { canonicalJson, concat, merkleRoot, sha256, toHex, type Canonical } from './batch';
import { loadBatchByDigest, parseCalendars, submitBatch, writeRun } from './ots';
import type { Env } from './env';

/** The shape of the OTS_BATCH_SIGNING secret: exactly what the batch-key:generate script writes. */
interface BatchSigningSecret {
  kid: string;
  jwk: JsonWebKey;
}

/**
 * The machine identity the close registers under. It names the closing machine (the legalpuente-ots
 * Worker), never a person; nothing about it is an authentication claim, only an attribution record.
 */
const CLOSE_ACTOR = 'worker:legalpuente-ots';

/** Everything a caller (the Worker's 04:00 dispatch, or a test) needs to know about one close attempt. */
export type CloseReason =
  | 'batch_signing_unavailable'
  | 'ots_unavailable'
  | 'evidence_storage_unavailable'
  | 'close_lost_race';

export type CloseBatchResult =
  | {
      closed: true;
      batchNumber: number;
      leafCount: number;
      /** H(R || s) of the closed batch, 64 lowercase hex — what was registered with the OTS layer. */
      d: string;
      /** The OTS layer's state for D; never 'verified', and 'registered' means a submit outage, honestly. */
      state: 'registered' | 'pending' | 'attested';
      errors: readonly { readonly calendar: string; readonly code: string }[];
      /** Set only when the record closed and D registered but the submit itself failed (R5). */
      reason?: 'close_submit_failed';
    }
  | { closed: false; reason: CloseReason };

/** The closed leaf set: one row per case manifest revision not yet in a batch, in registration order. */
interface OpenManifestRow {
  id: number;
  /** L = H(0x00 || M), lowercase hex, as registered at intake or on the work save. */
  leaf: string;
}

interface PreviousBatchRow {
  batch_number: number;
  d: string;
}

/**
 * The close's signing key, or null when the secret is unset or unparseable. A malformed secret is a
 * misconfiguration, not a crash: the close records the visible reason and closes nothing (R8), like a
 * missing secret.
 */
async function loadSigningKey(env: Env): Promise<{ kid: string; key: CryptoKey } | null> {
  if (!env.OTS_BATCH_SIGNING) return null;
  try {
    const secret = JSON.parse(env.OTS_BATCH_SIGNING) as BatchSigningSecret;
    if (typeof secret.kid !== 'string' || secret.kid === '' || typeof secret.jwk !== 'object' || secret.jwk === null) return null;
    const key = await crypto.subtle.importKey('jwk', secret.jwk, { name: 'Ed25519' }, false, ['sign']);
    return { kid: secret.kid, key };
  } catch {
    return null;
  }
}

/**
 * Guards the record before anything is hashed or signed, exactly as the manifest record is guarded: the
 * batch record is a verification contract, so a bad record must fail loudly here, not silently sign into
 * something a verifier can never reconstruct.
 */
function assertBatchRecord(record: BatchRecord): void {
  if (record.version !== BATCH_PROTOCOL_VERSION) throw new Error('batch record version');
  if (record.logId !== BATCH_LOG_ID) throw new Error('batch record logId');
  if (typeof record.keyId !== 'string' || record.keyId === '') throw new Error('batch record keyId');
  if (!Number.isSafeInteger(record.batchNumber) || record.batchNumber < 1) throw new Error('batch record batchNumber');
  if (typeof record.slot !== 'string' || !BATCH_SLOT.test(record.slot)) throw new Error('batch record slot');
  if (!Number.isSafeInteger(record.leafCount) || record.leafCount < 0) throw new Error('batch record leafCount');
  if (typeof record.root !== 'string' || !BATCH_SHA256.test(record.root)) throw new Error('batch record root');
  if (record.previousDigest !== null && !BATCH_SHA256.test(record.previousDigest)) {
    throw new Error('batch record previousDigest');
  }
}

/** Decode a lowercase-hex leaf digest to the exact bytes hashed by the tree. */
function unhex(value: string): Uint8Array<ArrayBuffer> {
  return Uint8Array.from(value.match(/../g)!, (byte) => parseInt(byte, 16));
}

/** Both D1 and the node:sqlite fake report changed rows as meta.changes. */
function changed(result: unknown): number {
  return Number((result as { meta?: { changes?: number } })?.meta?.changes ?? 0);
}

/**
 * The UTC calendar date of a scheduled close: one slot per day, whatever time the cron actually fires, so
 * the batch-per-slot invariant holds even if the cutoff time is ever moved. Derived from the event's
 * *scheduled* time (a custodian claim, like the slot itself), never from when the close happens to run.
 */
export function slotFor(scheduledTime: number): string {
  return new Date(scheduledTime).toISOString().slice(0, 10);
}

/** 'registered' for over an hour with no accepted proof anywhere: the loop's stuck metric, the close's too. */
async function countStuckRegistered(env: Env): Promise<number> {
  const stuck = await env.DB.prepare("SELECT COUNT(*) AS n FROM ots_batches WHERE state = 'registered' AND updated_at < ?")
    .bind(new Date(Date.now() - 3_600_000).toISOString())
    .first<{ n: number }>();
  return stuck?.n ?? 0;
}

export async function closeBatch(env: Env, options: { slot: string; at?: string }): Promise<CloseBatchResult> {
  const at = options.at ?? new Date().toISOString();
  const recordRun = async (reason: CloseReason): Promise<CloseBatchResult> => {
    // A close that closed nothing is a visible ots_runs reason, never silence (R8): a misconfigured or
    // dark Worker is a reason row, an overtaken one a lost-race row.
    await writeRun(env, { at, upgraded: 0, failed: 0, busy: 0, stuck_registered: await countStuckRegistered(env), reason });
    return { closed: false, reason };
  };

  const signing = await loadSigningKey(env);
  if (!signing) return recordRun('batch_signing_unavailable');
  const calendars = parseCalendars(env);
  if (!calendars || !calendars.length) return recordRun('ots_unavailable');
  if (!env.EVIDENCE) return recordRun('evidence_storage_unavailable');
  if (!BATCH_SLOT.test(options.slot)) throw new Error('batch record slot');

  // 1. The chain and the open leaf set. Both are read outside the close transaction: D1 batches are atomic
  //    and serialized, so whatever changes between these reads and the transaction is caught by the
  //    transaction's own guards below, and an overtaken close marks nothing and signs nothing into the log.
  const previous = await env.DB.prepare('SELECT batch_number, d FROM ots_batch_records ORDER BY batch_number DESC LIMIT 1')
    .first<PreviousBatchRow>();
  const batchNumber = (previous?.batch_number ?? 0) + 1;
  const { results: open } = await env.DB.prepare(
    'SELECT id, leaf FROM case_manifests WHERE batch_number IS NULL ORDER BY id',
  ).all<OpenManifestRow>();

  // 2. R, s, D — the proposal's Construction, verbatim, over what was just read. The exact canonical bytes
  //    are preserved (stored as the r column) because they are what was hashed and signed; the signature
  //    never covers any later reserialization of the record.
  const record: BatchRecord = {
    version: BATCH_PROTOCOL_VERSION,
    logId: BATCH_LOG_ID,
    keyId: signing.kid,
    batchNumber,
    slot: options.slot,
    leafCount: open.length,
    root: toHex(await merkleRoot(open.map((row) => unhex(row.leaf)))),
    previousDigest: previous?.d ?? null,
  };
  assertBatchRecord(record);
  // The record is a closed interface, so it carries no index signature for the canonical value type; its
  // shape was validated above and every value in it is re-checked by the serializer itself.
  const r = canonicalJson(record as unknown as Canonical);
  const rBytes = new TextEncoder().encode(r);
  const s = new Uint8Array(
    await crypto.subtle.sign(
      { name: 'Ed25519' },
      signing.key,
      concat([new TextEncoder().encode(BATCH_SIGNATURE_CONTEXT), new Uint8Array([0x00]), rBytes]),
    ),
  );
  const d = toHex(await sha256(concat([rBytes, s])));

  // 3. The close transaction: one D1 batch, all statements or nothing. The marking comes first, guarded
  //    twice — per row, to mark only still-open revisions, and by a NOT EXISTS on this batch number, so a
  //    close that read a stale previous number (a winner already committed this number while this close
  //    was between its reads) finds the winner's record and marks nothing. The record's INSERT is then
  //    guarded by its own marking: it only inserts when exactly leafCount rows now carry this batch number
  //    (for a stale number that count is the winner's marking, which matches only by accident — and then
  //    the real constraints below abort). Those constraints are the atomic backstops: PRIMARY KEY
  //    (batch_number), UNIQUE (slot) and UNIQUE (d) each make an overtaken close's INSERT throw and roll
  //    the whole transaction back, marking included.
  //
  //    Why nothing partial can survive: a D1 batch is one serialized transaction, so another close (or a
  //    registration) either fully precedes or fully follows it. A registration landing between the reads
  //    and the transaction changes nothing the record says — the marking marks exactly the read set, the
  //    record covers exactly what it marked, and the new revision simply closes the next day (a missed
  //    cutoff, which the proposal's open decision 2 already contemplates, never a silent tree change). A
  //    concurrent close either read a stale previous number — then NOT EXISTS makes its marking a no-op
  //    and the count guard or a unique constraint aborts its record — or it read a fresh one and won a
  //    different number outright; the loser of every interleaving is a complete no-op, and no path marks
  //    rows without a record. The final statement registers D and its nonce in the same transaction,
  //    guarded by this exact record's presence: a failed registration rolls everything back, and a
  //    process stop after commit leaves a visible, resumable 'registered' D rather than an orphan record.
  const statements = open.map(
    (row, index) =>
      env.DB
        .prepare(
          `UPDATE case_manifests SET batch_number = ?, leaf_index = ?
           WHERE id = ? AND batch_number IS NULL AND NOT EXISTS (SELECT 1 FROM ots_batch_records WHERE batch_number = ?)`,
        )
        .bind(batchNumber, index, row.id, batchNumber),
  );
  const recordInsertIndex = statements.length;
  statements.push(
    env.DB
      .prepare(
        `INSERT INTO ots_batch_records (batch_number, slot, log_id, key_id, leaf_count, root, previous_d, r, s, d, built_at, built_by)
         SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ? WHERE (SELECT COUNT(*) FROM case_manifests WHERE batch_number = ?) = ?`,
      )
      .bind(
        batchNumber,
        options.slot,
        record.logId,
        record.keyId,
        record.leafCount,
        record.root,
        record.previousDigest,
        r,
        s,
        d,
        at,
        CLOSE_ACTOR,
        batchNumber,
        open.length,
      ),
  );
  const batchId = crypto.randomUUID();
  const nonce = crypto.getRandomValues(new Uint8Array(32));
  statements.push(
    env.DB.prepare(
      `INSERT INTO ots_batches (batch_id, digest, state, nonce, registered_at, registered_by, updated_at)
       SELECT ?, ?, 'registered', ?, ?, ?, ? FROM ots_batch_records WHERE batch_number = ? AND d = ?
       ON CONFLICT (digest) DO NOTHING`,
    ).bind(batchId, d, nonce, at, CLOSE_ACTOR, at, batchNumber, d),
  );
  let inserted: unknown;
  try {
    const results = await env.DB.batch(statements);
    // Inspect the signed record INSERT, not a leaf UPDATE or the final OTS registration result.
    inserted = results[recordInsertIndex];
  } catch (error) {
    // Another close won this slot (or this batch number): it rolled this whole transaction back, marking
    // included, so nothing of this attempt exists — say so and record why.
    if (/UNIQUE constraint failed: ots_batch_records\.(batch_number|slot|d)\b/.test(String(error))) {
      return recordRun('close_lost_race');
    }
    throw error;
  }
  if (changed(inserted) !== 1) return recordRun('close_lost_race');

  // 4. D and its nonce are already registered (the D-C flip); submit the blinded commitment. The nonce
  //    was committed atomically with the record before any network byte. This is the OTS layer's
  //    staff path exactly: the nonce is committed to D1 before the first network byte (R3), only
  //    SHA-256(D || nonce) ever leaves (R2), a total outage leaves D 'registered' with the reasons in
  //    ots_attempts (R5), and re-encountering D resumes or replays instead of ever submitting a second
  //    blinded commitment of the same record (R7).
  const row = await loadBatchByDigest(env, d);
  if (!row) throw new Error('closed batch missing OTS registration');
  if (row.state !== 'registered') {
    // Replay (R7): D already has a proof lifecycle; return it without any network access.
    await writeRun(env, { at, upgraded: 0, failed: 0, busy: 0, stuck_registered: await countStuckRegistered(env) });
    return { closed: true, batchNumber, leafCount: open.length, d, state: row.state, errors: [] };
  }
  try {
    const result = await submitBatch(env, calendars, row);
    await writeRun(env, {
      at,
      upgraded: 0,
      failed: result.errors.length ? 1 : 0,
      busy: 0,
      stuck_registered: await countStuckRegistered(env),
    });
    return { closed: true, batchNumber, leafCount: open.length, d, state: result.state, errors: result.errors };
  } catch (error) {
    // Submit threw rather than returning failures (an honest bug or a broken configuration): the record
    // exists and D is registered, so nothing is lost — D waits 'registered' for a staff resume, counted in
    // the heartbeat row, and this reason row is the close's own record of why it never submitted.
    await writeRun(env, { at, upgraded: 0, failed: 1, busy: 0, stuck_registered: await countStuckRegistered(env), reason: 'close_submit_failed' });
    return { closed: true, batchNumber, leafCount: open.length, d, state: 'registered', errors: [], reason: 'close_submit_failed' };
  }
}
