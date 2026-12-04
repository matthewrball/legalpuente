/**
 * The daily close (A3), end to end over the real public and admin apps with the in-memory D1/R2 fakes:
 * every test value is recomputed here from the proposal's frozen construction text — the record R's exact
 * canonical bytes, the domain-separated signature s, the stamp digest D = H(R || s) — with a fixed,
 * fictional Ed25519 key, so nothing can silently drift from what was signed. All data is fictional; the
 * calendar is a stubbed global fetch; nothing here claims live Bitcoin verification, and nothing is ever
 * 'verified'. These tests also pin the honesty rules: the close is the one machine that registers Ds
 * (D-C, flipped), only the blinded commitment leaves, nothing closes until the secrets are set (R8),
 * anchored material never mutates (R7), and failures are rows (R5).
 */
import { BATCH_LOG_ID, BATCH_PROTOCOL_VERSION, BATCH_SIGNATURE_CONTEXT, sealJson, type OrgPublicKey, type Submission } from '@legalpuente/schema';
import { newTree, write, type Leaf, type Timestamp } from '@vitrified/typescript-opentimestamps';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { inclusionPath, merkleRoot, verifyInclusion } from '../src/batch';
import { closeBatch, slotFor } from '../src/close';
import { createAdminApp } from '../src/admin';
import { createPublicApp } from '../src/public';
import { runOtsUpgrades } from '../src/ots';
import { fakeEnv } from './fakes';

const CALENDAR = 'https://calendar.example';

// The fixed, fictional signing keys (generated once for these tests; the second exists to be the wrong key).
const SIGN_KID = 'lp-batch-20260101-4f1ct10a';
const SIGN_SECRET = {
  kid: SIGN_KID,
  jwk: { key_ops: ['sign'], ext: true, alg: 'Ed25519', kty: 'OKP', crv: 'Ed25519', x: 'r0Kq21zDUZ2uf2U1mj5s0D6k3UcljmF6cuIWNFFoVbs', d: 'H35cuA0QKX714aXiNhYpnM_VQ_4xrpijc2-iveaWukI' },
};
const WRONG_PUBLIC_JWK = { key_ops: ['verify'], ext: true, alg: 'Ed25519', kty: 'OKP', crv: 'Ed25519', x: 'RHdel6DErWRKWFRay2cRQ3HgKru1gDOZPafxRW8YFcY' };

// ---------------------------------------------------------------------------------------------
// The calendar stub, copied from ots.test.ts: POST /digest is a submission answered with a bare pending
// tree (standard .ots bytes without the detached prefix); failPost makes it a total outage.
// ---------------------------------------------------------------------------------------------

const pending = (url = CALENDAR): Leaf => ({ type: 'pending', url: new URL(url) });

function timestamp(leaves: Leaf[]): Timestamp {
  const tree = newTree();
  for (const leaf of leaves) tree.leaves.add(leaf);
  return { version: 1, fileHash: { algorithm: 'sha256', value: new Uint8Array(32) }, tree };
}

function calendarBody(leaves: Leaf[]): Uint8Array<ArrayBuffer> {
  const prefix = write(timestamp([]));
  return new Uint8Array(write(timestamp(leaves)).slice(prefix.length));
}

function stubCalendars(over: { failPost?: boolean } = {}) {
  const calls: { url: string; method: string; body?: Uint8Array }[] = [];
  const fetcher = vi.fn<typeof fetch>(async (input, init) => {
    const url = input instanceof URL ? input.href : input.toString();
    calls.push({ url, method: init?.method ?? 'GET', body: init?.body ? new Uint8Array(init.body as Uint8Array) : undefined });
    if (init?.method === 'POST') {
      if (over.failPost) throw new Error('fictional outage');
      return new Response(calendarBody([pending()]));
    }
    return new Response(null, { status: 404 });
  });
  vi.stubGlobal('fetch', fetcher);
  return { fetcher, calls };
}

// ---------------------------------------------------------------------------------------------
// The case machinery, copied from manifest.test.ts: intake registers revision 0, work saves append.
// ---------------------------------------------------------------------------------------------

interface ManifestRow {
  id: number;
  case_code: string;
  revision: number;
  m: string;
  leaf: string;
  built_at: string;
  built_by: string | null;
  batch_number: number | null;
  leaf_index: number | null;
}

interface BatchRecordRow {
  batch_number: number;
  slot: string;
  log_id: string;
  key_id: string;
  leaf_count: number;
  root: string;
  previous_d: string | null;
  r: string;
  s: Uint8Array<ArrayBuffer>;
  d: string;
  built_at: string;
  built_by: string;
}

let testimonyKey: OrgPublicKey;

beforeAll(async () => {
  const pair = (await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits'])) as CryptoKeyPair;
  const jwk = await crypto.subtle.exportKey('jwk', pair.publicKey);
  testimonyKey = { kid: 'test-testimony', jwk: { kty: 'EC', crv: 'P-256', x: jwk.x!, y: jwk.y! } };
});

const CROCKFORD = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
const newNumber = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => CROCKFORD[b & 31])
    .join('')
    .match(/.{4}/g)!
    .join('-');

async function submission(overrides: Partial<Submission> = {}): Promise<Submission> {
  return {
    schemaVersion: 3,
    clientSubmissionId: crypto.randomUUID(),
    submittedAt: new Date().toISOString(),
    testimony: await sealJson(testimonyKey, { story: 'sealed' }),
    consentSignature: await sealJson(testimonyKey, { name: 'sealed' }),
    identity: null,
    evidenceUploadIds: [],
    confirmationNumber: newNumber(),
    ...overrides,
  };
}

const enc = new TextEncoder();
const hex = (bytes: Uint8Array) => Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
const unhex = (value: string): Uint8Array<ArrayBuffer> => Uint8Array.from(value.match(/../g)!, (byte) => parseInt(byte, 16));
const sha256 = async (bytes: Uint8Array<ArrayBuffer>): Promise<Uint8Array<ArrayBuffer>> =>
  new Uint8Array(await crypto.subtle.digest('SHA-256', new Uint8Array(bytes)));
const concatBytes = (parts: Uint8Array<ArrayBuffer>[]): Uint8Array<ArrayBuffer> => {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
};

function setup(over: Partial<Parameters<typeof fakeEnv>[0]> = {}) {
  const { env, sqlite, objects } = fakeEnv({
    DEV_ADMIN_EMAIL: 'staff@example.org',
    OTS_CALENDARS: CALENDAR,
    OTS_BATCH_SIGNING: JSON.stringify(SIGN_SECRET),
    ...over,
  });
  const pub = createPublicApp();
  const admin = createAdminApp();
  const call = (app: typeof pub | typeof admin, path: string, init: RequestInit = {}) =>
    app.request(`http://localhost${path}`, init, env);
  const upload = (bytes: Uint8Array<ArrayBuffer>) =>
    call(pub, '/v1/evidence', { method: 'POST', headers: { 'content-type': 'application/octet-stream' }, body: bytes });
  const sent = async (overrides: Partial<Submission> = {}) => {
    const res = await call(pub, '/v1/submissions', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(await submission(overrides)) });
    expect(res.status).toBe(201);
    return { caseCode: ((await res.json()) as { caseCode: string }).caseCode };
  };
  const putWork = (code: string, work: unknown) =>
    call(admin, `/api/cases/${code}/work`, { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ work }) });
  const manifests = () => sqlite.prepare('SELECT * FROM case_manifests ORDER BY id').all() as unknown as ManifestRow[];
  const batchRecord = (batchNumber: number) => sqlite.prepare('SELECT * FROM ots_batch_records WHERE batch_number = ?').get(batchNumber) as unknown as BatchRecordRow;
  const batchRecords = () => sqlite.prepare('SELECT * FROM ots_batch_records ORDER BY batch_number').all() as unknown as BatchRecordRow[];
  const otsBatch = (digest: string) => sqlite.prepare('SELECT * FROM ots_batches WHERE digest = ?').get(digest) as { batch_id: string; digest: string; state: string; nonce: Uint8Array; registered_by: string } | undefined;
  const runs = () => sqlite.prepare('SELECT * FROM ots_runs ORDER BY at').all() as { at: string; reason: string | null; failed: number }[];
  const attempts = (batchId: string) => sqlite.prepare('SELECT kind, calendar, code FROM ots_attempts WHERE batch_id = ?').all(batchId) as { kind: string; calendar: string; code: string }[];
  return { env, sqlite, objects, call, upload, sent, putWork, manifests, batchRecord, batchRecords, otsBatch, runs, attempts };
}

afterEach(() => vi.unstubAllGlobals());

describe('the daily close, recomputed from the frozen construction text', () => {
  it.each([false, true])('handles D1 JSON-array nonces without coercing invalid bytes (invalid=%s)', async (invalid) => {
    const t = setup();
    const { fetcher, calls } = stubCalendars();
    await t.sent();
    const realPrepare = t.env.DB.prepare.bind(t.env.DB);
    t.env.DB.prepare = (query) => {
      const st = realPrepare(query);
      if (query !== 'SELECT * FROM ots_batches WHERE digest = ?') return st;
      return {
        ...st,
        bind: (...values: unknown[]) => {
          const bound = st.bind(...values);
          return {
            ...bound,
            first: async () => {
              const row = await bound.first();
              if (!row) return null;
              const nonce = Array.from(row.nonce as Uint8Array);
              if (invalid) nonce[0] = 256; // Uint8Array.from alone would silently truncate this to zero
              return { ...row, nonce };
            },
          };
        },
      } as typeof st;
    };
    const result = await closeBatch(t.env, { slot: '2026-12-03' });
    if (invalid) {
      expect(result).toMatchObject({ closed: true, state: 'registered', reason: 'close_submit_failed' });
      expect(fetcher).not.toHaveBeenCalled();
    } else {
      expect(result).toMatchObject({ closed: true, state: 'pending' });
      const record = t.batchRecord(1);
      const nonce = new Uint8Array(t.otsBatch(record.d)!.nonce);
      expect(calls[0]!.body).toEqual(await sha256(concatBytes([unhex(record.d), nonce])));
    }
  });

  it('signs the day\'s leaf set: R over the open revisions, s and D recomputed here, D registered by the machine', async () => {
    const t = setup();
    const { fetcher, calls } = stubCalendars();
    const { caseCode } = await t.sent();
    await t.putWork(caseCode, await sealJson(testimonyKey, { notes: 'first' }));
    const rows = t.manifests();
    expect(rows).toHaveLength(2); // intake revision 0 + the work revision 1

    const result = await closeBatch(t.env, { slot: '2026-12-03' });
    expect(result).toMatchObject({ closed: true, batchNumber: 1, leafCount: 2 });
    const { d } = result as { closed: true; d: string };

    // The record row keeps everything, exactly as hashed and signed — and nothing ever changes it (R7).
    const record = t.batchRecord(1);
    expect(record.built_by).toBe('worker:legalpuente-ots');
    expect(record.slot).toBe('2026-12-03');
    expect(record.key_id).toBe(SIGN_KID);
    expect(record.log_id).toBe(BATCH_LOG_ID);
    expect(record.previous_d).toBeNull(); // genesis
    expect(record.leaf_count).toBe(2);

    // R: the exact canonical record bytes, written out here by hand from the frozen field list (JCS order).
    const root = await merkleRoot(rows.map((row) => unhex(row.leaf)));
    const expectedR =
      `{"batchNumber":1,"keyId":${JSON.stringify(SIGN_KID)},"leafCount":2,"logId":${JSON.stringify(BATCH_LOG_ID)}` +
      `,"previousDigest":null,"root":${JSON.stringify(hex(root))},"slot":"2026-12-03","version":${BATCH_PROTOCOL_VERSION}}`;
    expect(record.r).toBe(expectedR);

    // s = Ed25519.Sign(sk, UTF8("legalpuente/batch/v1") || 0x00 || R), recomputed with the same fixed key.
    const sk = await crypto.subtle.importKey('jwk', SIGN_SECRET.jwk, { name: 'Ed25519' }, false, ['sign']);
    const rBytes = enc.encode(record.r);
    const expectedS = new Uint8Array(
      await crypto.subtle.sign({ name: 'Ed25519' }, sk, concatBytes([enc.encode(BATCH_SIGNATURE_CONTEXT), new Uint8Array([0x00]), rBytes])),
    );
    expect(expectedS).toHaveLength(64);
    expect(record.s).toHaveLength(64);
    expect(hex(record.s)).toBe(hex(expectedS));

    // D = H(R || s) over the raw signature, recomputed here from the record row's own bytes.
    expect(record.d).toBe(hex(await sha256(concatBytes([rBytes, record.s]))));
    expect(d).toBe(record.d);

    // The signature verifies under the custodian public key, and nothing else's: a wrong key or a tampered
    // record fails — never a 'verified' claim, just this check's honest yes or no.
    const verifySig = async (publicJwk: unknown, r: string, s: Uint8Array<ArrayBuffer>) => {
      const vk = await crypto.subtle.importKey('jwk', publicJwk as JsonWebKey, { name: 'Ed25519' }, false, ['verify']);
      return crypto.subtle.verify({ name: 'Ed25519' }, vk, s, concatBytes([enc.encode(BATCH_SIGNATURE_CONTEXT), new Uint8Array([0x00]), enc.encode(r)]));
    };
    const custodianPublic = { key_ops: ['verify'], ext: true, alg: 'Ed25519', kty: 'OKP', crv: 'Ed25519', x: SIGN_SECRET.jwk.x };
    expect(await verifySig(custodianPublic, record.r, record.s)).toBe(true);
    expect(await verifySig(WRONG_PUBLIC_JWK, record.r, record.s)).toBe(false);
    expect(await verifySig(custodianPublic, record.r.replace('"leafCount":2', '"leafCount":3'), record.s)).toBe(false);

    // The closed leaves keep their batch material, and each one still proves into the signed root.
    for (const row of t.manifests()) {
      expect(row.batch_number).toBe(1);
      expect(row.leaf_index).toBe(row.id === rows[0]!.id ? 0 : 1);
    }
    const closedLeaves = rows.map((row) => unhex(row.leaf));
    for (const row of rows) {
      const index = row.id === rows[0]!.id ? 0 : 1;
      expect(await verifyInclusion(unhex(row.leaf), index, 2, await inclusionPath(closedLeaves, index), unhex(record.root))).toBe(true);
    }

    // The D-C flip, in a row: the machine registered D (never in the audit log) and only H(D || nonce) left.
    const ots = t.otsBatch(d)!;
    expect(ots.registered_by).toBe('worker:legalpuente-ots');
    expect(ots.state).toBe('pending');
    // The one audit row is the work save (already audited since A2); the close, having no HTTP actor,
    // wrote none — its record is registered_by, ots_runs and ots_attempts.
    expect(t.sqlite.prepare('SELECT COUNT(*) AS n FROM audit').get()).toEqual({ n: 1 });
    expect(t.sqlite.prepare("SELECT COUNT(*) AS n FROM audit WHERE action <> 'save_work'").get()).toEqual({ n: 0 });
    expect(fetcher).toHaveBeenCalledTimes(1);
    const sent = calls[0]!.body!;
    expect(sent).not.toEqual(unhex(d));
    expect(sent).toEqual(await sha256(concatBytes([unhex(d), new Uint8Array(ots.nonce)])));
    expect(t.runs().every((run) => run.reason === null)).toBe(true);
  });

  it('chains the next day onto the previous D, closes only the new revisions, and never re-closes one', async () => {
    const t = setup();
    stubCalendars();
    const { caseCode } = await t.sent();
    await closeBatch(t.env, { slot: '2026-12-03' });
    // Nothing new on the 4th: an empty batch closes anyway, root H(empty), still registered.
    const empty = await closeBatch(t.env, { slot: '2026-12-04' });
    expect(empty).toMatchObject({ closed: true, batchNumber: 2, leafCount: 0 });
    const emptyRecord = t.batchRecord(2);
    expect(emptyRecord.root).toBe(hex(await sha256(new Uint8Array(0))));
    expect(emptyRecord.previous_d).toBe(t.batchRecord(1).d);
    expect(t.otsBatch(emptyRecord.d)!.state).toBe('pending');

    // New work on the 5th: its revision is the whole leaf set, chained onto the empty batch's D.
    await t.putWork(caseCode, await sealJson(testimonyKey, { notes: 'quinta' }));
    const third = await closeBatch(t.env, { slot: '2026-12-05' });
    expect(third).toMatchObject({ closed: true, batchNumber: 3, leafCount: 1 });
    const thirdRecord = t.batchRecord(3);
    expect(thirdRecord.previous_d).toBe(emptyRecord.d);
    const day3Rows = t.manifests().filter((row) => row.batch_number === 3);
    expect(day3Rows.map((row) => row.revision)).toEqual([1]);
    // Batch numbers advance by one; every record's previous_d is the record before it; genesis is null.
    const records = t.batchRecords();
    expect(records.map((row) => row.batch_number)).toEqual([1, 2, 3]);
    expect(records.map((row) => row.previous_d)).toEqual([null, records[0]!.d, records[1]!.d]);
    // Anchored material never mutates (R7): the first day's record row and its marking are already frozen.
    expect(() => t.sqlite.prepare("UPDATE ots_batch_records SET r = 'x' WHERE batch_number = 1").run()).toThrow(/append-only/);
    expect(() => t.sqlite.prepare('DELETE FROM ots_batch_records WHERE batch_number = 1').run()).toThrow(/append-only/);
  });

  it('rotates to a new kid without changing old signed bytes or breaking the previous-D chain', async () => {
    const t = setup();
    stubCalendars();
    await t.sent();
    await closeBatch(t.env, { slot: '2026-12-03' });
    const first = t.batchRecord(1);
    const rotated = await crypto.subtle.generateKey('Ed25519', true, ['sign', 'verify']);
    t.env.OTS_BATCH_SIGNING = JSON.stringify({ kid: 'fictional-rotated-kid', jwk: await crypto.subtle.exportKey('jwk', rotated.privateKey) });
    await closeBatch(t.env, { slot: '2026-12-04' });
    const second = t.batchRecord(2);
    expect(second.key_id).toBe('fictional-rotated-kid');
    expect(second.previous_d).toBe(first.d);
    expect(t.batchRecord(1)).toEqual(first);
    const message = concatBytes([enc.encode(BATCH_SIGNATURE_CONTEXT), new Uint8Array([0]), enc.encode(second.r)]);
    expect(await crypto.subtle.verify('Ed25519', rotated.publicKey, second.s, message)).toBe(true);
    const previousKey = await crypto.subtle.importKey('jwk', {
      ...WRONG_PUBLIC_JWK, x: SIGN_SECRET.jwk.x,
    }, 'Ed25519', false, ['verify']);
    expect(await crypto.subtle.verify('Ed25519', previousKey, second.s, message)).toBe(false);
  });
});

describe('a close that closes nothing is a visible reason, never silence (R8)', () => {
  it.each(['not-json', '{}', JSON.stringify({ ...SIGN_SECRET, kid: '' }), JSON.stringify({
    kid: SIGN_KID, jwk: { ...WRONG_PUBLIC_JWK, key_ops: ['sign'] },
  })])('stays dark for a malformed or non-private signing secret (%#)', async (secret) => {
    const t = setup({ OTS_BATCH_SIGNING: secret });
    const { fetcher } = stubCalendars();
    await t.sent();
    expect(await closeBatch(t.env, { slot: '2026-12-03' })).toEqual({ closed: false, reason: 'batch_signing_unavailable' });
    expect(t.batchRecords()).toEqual([]);
    expect(t.manifests().every((row) => row.batch_number === null)).toBe(true);
    expect(t.runs().map((run) => run.reason)).toEqual(['batch_signing_unavailable']);
    expect(fetcher).not.toHaveBeenCalled();
  });

  it('records batch_signing_unavailable without the signing secret, and nothing else happens', async () => {
    const t = setup({ OTS_BATCH_SIGNING: undefined });
    const { fetcher } = stubCalendars();
    await t.sent();
    expect(await closeBatch(t.env, { slot: '2026-12-03' })).toEqual({ closed: false, reason: 'batch_signing_unavailable' });
    expect(t.batchRecords()).toEqual([]);
    expect(t.sqlite.prepare('SELECT COUNT(*) AS n FROM ots_batches').get()).toEqual({ n: 0 });
    expect(t.manifests().every((row) => row.batch_number === null)).toBe(true);
    expect(t.runs().map((run) => run.reason)).toEqual(['batch_signing_unavailable']);
    expect(fetcher).not.toHaveBeenCalled();
  });

  it('records ots_unavailable without calendars (nothing signs, nothing closes), and evidence_storage_unavailable without R2', async () => {
    const noCalendars = setup({ OTS_CALENDARS: undefined });
    stubCalendars();
    await noCalendars.sent();
    expect(await closeBatch(noCalendars.env, { slot: '2026-12-03' })).toEqual({ closed: false, reason: 'ots_unavailable' });
    expect(noCalendars.batchRecords()).toEqual([]);
    expect(noCalendars.runs().map((run) => run.reason)).toEqual(['ots_unavailable']);

    const noBucket = setup({ EVIDENCE: undefined });
    stubCalendars();
    await noBucket.sent();
    expect(await closeBatch(noBucket.env, { slot: '2026-12-03' })).toEqual({ closed: false, reason: 'evidence_storage_unavailable' });
    expect(noBucket.batchRecords()).toEqual([]);
    expect(noBucket.runs().map((run) => run.reason)).toEqual(['evidence_storage_unavailable']);
  });

  it('keeps a close-time submit outage honest: the record exists, D is registered, the failure is a row', async () => {
    const t = setup();
    stubCalendars({ failPost: true });
    await t.sent();
    const result = await closeBatch(t.env, { slot: '2026-12-03' });
    expect(result).toMatchObject({ closed: true, batchNumber: 1, state: 'registered' });
    const { d } = result as { d: string };
    expect(t.otsBatch(d)!.state).toBe('registered');
    expect(t.attempts(t.otsBatch(d)!.batch_id)).toEqual([{ kind: 'submit', calendar: CALENDAR, code: 'request_failed' }]);
    // The close's run row counts its failed submit; D waits 'registered' for a staff resume (R5).
    expect(t.runs().map((run) => [run.failed, run.reason])).toEqual([[1, null]]);
  });

  it('keeps a proof-storage outage resumable with the original nonce and immutable record', async () => {
    const t = setup();
    const { calls } = stubCalendars();
    await t.sent();
    vi.spyOn(t.env.EVIDENCE!, 'put').mockRejectedValueOnce(new Error('fictional_proof_storage_outage'));
    const result = await closeBatch(t.env, { slot: '2026-12-03' });
    expect(result).toMatchObject({ closed: true, state: 'registered', reason: 'close_submit_failed' });
    const record = t.batchRecord(1);
    const registration = t.otsBatch(record.d)!;
    expect(t.runs().map((run) => run.reason)).toEqual(['close_submit_failed']);
    expect(t.objects.has(`ots/${registration.batch_id}.ots`)).toBe(false);
    const resume = await t.call(createAdminApp(), '/api/ots/batches', {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ digest: record.d }),
    });
    expect(resume.status).toBe(200);
    expect(await resume.json()).toMatchObject({ state: 'pending' });
    expect(t.batchRecord(1)).toEqual(record);
    expect(t.otsBatch(record.d)!.nonce).toEqual(registration.nonce);
    expect(calls).toHaveLength(2);
    expect(calls[0]!.body).toEqual(calls[1]!.body);
    expect(t.objects.has(`ots/${registration.batch_id}.ots`)).toBe(true);
  });
});

describe('one close per slot, never a partial anything', () => {
  it('rolls the signed record and leaf markings back when OTS registration cannot be committed', async () => {
    const t = setup();
    const { fetcher } = stubCalendars();
    await t.sent();
    t.sqlite.exec(`CREATE TRIGGER fictional_registration_outage BEFORE INSERT ON ots_batches
      BEGIN SELECT RAISE(ABORT, 'fictional_registration_outage'); END;`);

    await expect(closeBatch(t.env, { slot: '2026-12-03' })).rejects.toThrow('fictional_registration_outage');
    expect(t.batchRecords()).toEqual([]);
    expect(t.manifests().map((row) => [row.batch_number, row.leaf_index])).toEqual([[null, null]]);
    expect(t.sqlite.prepare('SELECT COUNT(*) AS n FROM ots_batches').get()).toEqual({ n: 0 });
    expect(fetcher).not.toHaveBeenCalled();

    t.sqlite.exec('DROP TRIGGER fictional_registration_outage');
    expect(await closeBatch(t.env, { slot: '2026-12-03' })).toMatchObject({ closed: true, batchNumber: 1, state: 'pending' });
  });

  it('keeps D and its nonce recoverable when the close commits but its acknowledgement is lost', async () => {
    const t = setup();
    const { fetcher, calls } = stubCalendars();
    await t.sent();
    const realBatch = t.env.DB.batch.bind(t.env.DB);
    vi.spyOn(t.env.DB, 'batch').mockImplementationOnce(async (statements) => {
      await realBatch(statements); // the complete close committed; the caller never receives the reply
      throw new Error('fictional_commit_reply_lost');
    });
    const at = new Date(Date.now() - 2 * 3_600_000).toISOString();
    await expect(closeBatch(t.env, { slot: '2026-12-03', at })).rejects.toThrow('fictional_commit_reply_lost');

    const record = t.batchRecord(1);
    expect(record.leaf_count).toBe(1);
    const registered = t.otsBatch(record.d);
    expect(registered).toMatchObject({ state: 'registered', registered_by: 'worker:legalpuente-ots' });
    const nonce = new Uint8Array(registered!.nonce);
    expect(nonce).toHaveLength(32);
    expect(fetcher).not.toHaveBeenCalled();

    // A duplicate close cannot recreate the record or nonce, and the loop only counts the stuck D — it
    // does not submit. Staff resume remains the one recovery action, using the already committed nonce.
    expect(await closeBatch(t.env, { slot: '2026-12-03' })).toEqual({ closed: false, reason: 'close_lost_race' });
    expect(await runOtsUpgrades(t.env)).toMatchObject({ stuckRegistered: 1, upgraded: 0 });
    expect(fetcher).not.toHaveBeenCalled();
    const response = await t.call(createAdminApp(), '/api/ots/batches', {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ digest: record.d }),
    });
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ batchId: registered!.batch_id, state: 'pending' });
    expect(t.otsBatch(record.d)!.nonce).toEqual(nonce);
    expect(t.batchRecords()).toHaveLength(1);
    expect(calls).toHaveLength(1);
    expect(calls[0]!.body).toEqual(await sha256(concatBytes([unhex(record.d), nonce])));
  });

  it('checks the record INSERT result, never a leaf UPDATE or OTS registration result, before submitting D', async () => {
    const t = setup();
    const { fetcher } = stubCalendars();
    await t.sent();
    // Pin the D1 batch-result boundary: the leaf statement reports one change, but the guarded record
    // INSERT reports none. This stub performs no writes; the close must inspect the record statement,
    // not the preceding leaf statement or the following OTS registration statement.
    const batch = vi.spyOn(t.env.DB, 'batch').mockImplementationOnce(async (statements) =>
      statements.map((_, index) => ({ results: [], meta: { changes: index === statements.length - 2 ? 0 : 1 } })),
    );

    expect(await closeBatch(t.env, { slot: '2026-12-03' })).toEqual({ closed: false, reason: 'close_lost_race' });
    expect(batch).toHaveBeenCalledTimes(1);
    expect(batch.mock.calls[0]![0]).toHaveLength(3); // leaf UPDATE, record INSERT, OTS registration
    expect(t.batchRecords()).toEqual([]);
    expect(t.sqlite.prepare('SELECT COUNT(*) AS n FROM ots_batches').get()).toEqual({ n: 0 });
    expect(t.manifests().every((row) => row.batch_number === null)).toBe(true);
    expect(t.runs().map((run) => run.reason)).toEqual(['close_lost_race']);
    expect(fetcher).not.toHaveBeenCalled();
  });

  it('lets two closes of the same slot race: one closes, the other marks nothing and records why', async () => {
    const t = setup();
    stubCalendars();
    await t.sent();
    await t.putWork(t.manifests()[0]!.case_code, await sealJson(testimonyKey, { notes: 'x' }));
    const [first, second] = await Promise.all([closeBatch(t.env, { slot: '2026-12-03' }), closeBatch(t.env, { slot: '2026-12-03' })]);
    // Both read the same previous number and the same open leaves, so both try to insert record 1: the
    // winner commits (its marking brought the count to leafCount), and the loser either marks nothing (its
    // NOT EXISTS finds the winner's record) and is skipped by the count guard, or runs its insert into the
    // primary key and rolls back. Either way: one record, nothing partial, nothing lost.
    expect([first, second].filter((r) => r.closed)).toHaveLength(1);
    expect([first, second].filter((r) => !r.closed)).toEqual([{ closed: false, reason: 'close_lost_race' }]);
    expect(t.batchRecords()).toHaveLength(1);
    expect(t.sqlite.prepare('SELECT COUNT(*) AS n FROM ots_batches').get()).toEqual({ n: 1 });
    // Nothing partial survived the loser: two markings, one record, one registration, and the loser's
    // lost-race reason row sits beside the winner's silent one.
    expect(t.manifests().every((row) => row.batch_number === 1)).toBe(true);
    // Default sort is on the string form, so 'close_lost_race' sorts before 'null': the winner's silent
    // run row came first (chronological), the loser's reason second.
    expect(t.runs().map((run) => run.reason).sort()).toEqual(['close_lost_race', null]);
  });

  it('survives a close reading a stale previous number between its reads: the winner\'s record makes its marking a no-op', async () => {
    const t = setup();
    stubCalendars();
    await t.sent();
    await t.sent();
    // The v1 hole, exactly: close A reads prev (none yet), a full close B takes that same number and
    // commits while A is between its reads, and a third intake registers after B — so A's open read sees
    // exactly one leaf B never read, with the same batch number B already owns. Without the marking's
    // NOT EXISTS guard, A would mark that leaf into B's number and then skip its own record (the count
    // would not match), leaving a marking without a record — the loser here must be a complete no-op.
    const realPrepare = t.env.DB.prepare.bind(t.env.DB);
    let armed = true;
    t.env.DB.prepare = (query: string) => {
      const st = realPrepare(query);
      if (armed && query.includes('FROM case_manifests WHERE batch_number IS NULL')) {
        armed = false;
        return {
          ...st,
          all: async () => {
            await closeBatch(t.env, { slot: '2026-12-03' }); // B: prev 0 -> number 1, closes the first two
            await t.sent(); // the third case: registered after B, never read by it
            return st.all();
          },
        } as typeof st;
      }
      return st;
    };
    const stale = await closeBatch(t.env, { slot: '2026-12-04' }); // A: read prev 0 -> number 1 = B's
    expect(stale).toEqual({ closed: false, reason: 'close_lost_race' });
    // B closed exactly its two leaves; A's leaf was never marked into anything; nothing partial.
    const records = t.batchRecords();
    expect(records).toHaveLength(1);
    expect(records[0]!.leaf_count).toBe(2);
    expect(t.manifests().map((row) => [row.batch_number, row.leaf_index])).toEqual([[1, 0], [1, 1], [null, null]]);
    expect(t.sqlite.prepare('SELECT COUNT(*) AS n FROM ots_batches').get()).toEqual({ n: 1 });
    expect(t.runs().map((run) => run.reason).sort()).toEqual(['close_lost_race', null]);
    // The orphaned revision closes the next day under a fresh number, chained onto B's D.
    const next = await closeBatch(t.env, { slot: '2026-12-05' });
    expect(next).toMatchObject({ closed: true, batchNumber: 2, leafCount: 1 });
    expect(t.batchRecord(2).previous_d).toBe(records[0]!.d);
    expect(t.manifests().map((row) => row.batch_number)).toEqual([1, 1, 2]);
  });

  it('refuses a second close of the same slot even after the first is long done, and closes the next slot empty', async () => {
    const t = setup();
    stubCalendars();
    await t.sent();
    expect(await closeBatch(t.env, { slot: '2026-12-03' })).toMatchObject({ closed: true });
    expect(await closeBatch(t.env, { slot: '2026-12-03' })).toEqual({ closed: false, reason: 'close_lost_race' });
    expect(t.batchRecords()).toHaveLength(1);
    // A late duplicate delivered in the next minute (same scheduled date) still loses.
    expect(await closeBatch(t.env, { slot: '2026-12-03' })).toEqual({ closed: false, reason: 'close_lost_race' });
    // The next slot closes empty (nothing was pending) and chains onto the winner.
    const next = await closeBatch(t.env, { slot: '2026-12-04' });
    expect(next).toMatchObject({ closed: true, batchNumber: 2, leafCount: 0 });
    expect(t.batchRecord(2).previous_d).toBe(t.batchRecord(1).d);
    expect(t.sqlite.prepare('SELECT COUNT(*) AS n FROM ots_batches').get()).toEqual({ n: 2 });
  });

  it('closes exactly what it read when a registration lands between the read and the close transaction', async () => {
    const t = setup();
    stubCalendars();
    await t.sent();
    // A manifest revision appearing after the close read its leaf set but before its transaction: the
    // record covers exactly what it marked (the read set), the late revision never signs into a tree that
    // does not contain it, and it closes the next day. A missed cutoff, never a silent tree change.
    let raced = false;
    const realBatch = t.env.DB.batch.bind(t.env.DB);
    t.env.DB.batch = async (statements: Parameters<typeof realBatch>[0]) => {
      if (!raced) {
        raced = true; // between closeBatch's reads and its close transaction: another intake lands
        await t.sent();
      }
      return realBatch(statements);
    };
    const result = await closeBatch(t.env, { slot: '2026-12-03' });
    expect(result).toMatchObject({ closed: true, batchNumber: 1, leafCount: 1 });
    // The read set (the first case's intake revision) is marked and closed; the raced revision stays open.
    const rows = t.manifests();
    expect(rows).toHaveLength(2);
    expect(rows[0]!.batch_number).toBe(1);
    expect(rows[0]!.leaf_index).toBe(0);
    expect(rows[1]!.batch_number).toBeNull();
    // The next day closes the raced revision, chained onto the first day's D.
    const next = await closeBatch(t.env, { slot: '2026-12-04' });
    expect(next).toMatchObject({ closed: true, batchNumber: 2, leafCount: 1 });
    expect(t.batchRecord(2).previous_d).toBe(t.batchRecord(1).d);
    expect(t.manifests().map((row) => [row.batch_number, row.leaf_index])).toEqual([[1, 0], [2, 0]]);
    expect(t.sqlite.prepare('SELECT COUNT(*) AS n FROM ots_batches').get()).toEqual({ n: 2 });
  });
});

describe('the slot', () => {
  it('is the scheduled UTC calendar date, whenever the close actually runs', () => {
    expect(slotFor(Date.UTC(2026, 11, 3, 4, 0, 0))).toBe('2026-12-03');
    expect(slotFor(Date.UTC(2026, 11, 3, 4, 0, 0, 250))).toBe('2026-12-03');
    // A retried 04:00 close delivered late the same UTC day keeps its scheduled slot...
    expect(slotFor(Date.UTC(2026, 11, 3, 23, 59, 59))).toBe('2026-12-03');
    // ...and one delivered past midnight (a whole day late) keeps the scheduled date too: a custodian claim.
    expect(slotFor(Date.UTC(2026, 11, 4, 0, 0, 1))).toBe('2026-12-04');
  });

  it('is derived from the scheduled time, never from when the close runs, and one slot is one batch', async () => {
    const t = setup();
    stubCalendars();
    await t.sent();
    // Two closes of the same day's slot, one at 04:00 sharp and one delivered at 22:31.
    expect(await closeBatch(t.env, { slot: '2026-12-03' })).toMatchObject({ closed: true, batchNumber: 1 });
    expect(await closeBatch(t.env, { slot: '2026-12-03' })).toEqual({ closed: false, reason: 'close_lost_race' });
    expect(t.batchRecords()).toHaveLength(1);
  });
});
