/**
 * OTS integration tests, all with fictional digests, .example calendars and synthetic attestations. The
 * calendar is a stubbed global fetch (the adapter's built-in transport is never used); nothing here claims
 * live Bitcoin verification. In particular these tests pin the integration rules: the nonce is committed to
 * D1 before the first network byte, only the blinded digest leaves, D1 never claims more than the stored
 * proof bytes say, failures are rows (never history rewrites), and nothing is ever 'verified'.
 */
import { inspectOtsProof } from '@legalpuente/ots';
import { newTree, write, type Leaf, type Timestamp } from '@vitrified/typescript-opentimestamps';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createAdminApp } from '../src/admin';
import { runOtsUpgrades } from '../src/ots';
import { fakeEnv } from './fakes';

const CALENDAR = 'https://calendar.example';
const SECOND = 'https://second.example';
const DIGEST_HEX = '12'.repeat(32);
const DIGEST = Uint8Array.from(DIGEST_HEX.match(/../g)!, (b) => parseInt(b, 16));
const ACTOR = 'staff@example.org';

const pending = (url = CALENDAR): Leaf => ({ type: 'pending', url: new URL(url) });
const bitcoin = (height = 123): Leaf => ({ type: 'bitcoin', height });

function timestamp(leaves: Leaf[], digest: Uint8Array = DIGEST): Timestamp {
  const tree = newTree();
  for (const leaf of leaves) tree.leaves.add(leaf);
  return { version: 1, fileHash: { algorithm: 'sha256', value: digest }, tree };
}

/** A calendar response: a bare tree, i.e. standard .ots bytes without the detached prefix. */
function calendarBody(leaves: Leaf[]): Uint8Array<ArrayBuffer> {
  const prefix = write(timestamp([]));
  return new Uint8Array(write(timestamp(leaves)).slice(prefix.length));
}

const hex = (bytes: Uint8Array) => Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
const sha256 = async (bytes: Uint8Array) => new Uint8Array(await crypto.subtle.digest('SHA-256', new Uint8Array(bytes)));

/** Fetch stub: POST /digest is a submission, GET /timestamp/... is an upgrade; failUrls always throw. */
function stubCalendars(fetches: { post?: Leaf[]; get?: Leaf[]; failPost?: boolean; failGet?: boolean; failUrls?: string[]; notFoundGet?: boolean } = {}) {
  const calls: { url: string; method: string; body?: Uint8Array }[] = [];
  const fetcher = vi.fn<typeof fetch>(async (input, init) => {
    const url = input instanceof URL ? input.href : input.toString();
    calls.push({ url, method: init?.method ?? 'GET', body: init?.body ? new Uint8Array(init.body as Uint8Array) : undefined });
    if (fetches.failUrls?.some((prefix) => url.startsWith(prefix))) throw new Error('fictional outage');
    if (init?.method !== 'POST' && fetches.notFoundGet && url.includes('/timestamp/')) {
      // Healthy waiting: calendars answer 404 while the commitment still waits on Bitcoin.
      return new Response(null, { status: 404 });
    }
    if (init?.method === 'POST') {
      if (fetches.failPost) throw new Error('fictional outage');
      return new Response(calendarBody(fetches.post ?? [pending()]));
    }
    if (fetches.failGet) throw new Error('fictional outage');
    if (url.includes('/timestamp/')) return new Response(calendarBody(fetches.get ?? [bitcoin()]));
    return new Response(null, { status: 404 });
  });
  vi.stubGlobal('fetch', fetcher);
  return { fetcher, calls };
}

function setup(over: Partial<Parameters<typeof fakeEnv>[0]> = {}) {
  const { env, sqlite, objects } = fakeEnv({ DEV_ADMIN_EMAIL: ACTOR, OTS_CALENDARS: CALENDAR, ...over });
  const admin = createAdminApp();
  const call = (path: string, init: RequestInit = {}) => admin.request(`http://localhost${path}`, init, env);
  const post = (path: string, body: unknown) =>
    call(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  const register = (digest: string = DIGEST_HEX) => post('/api/ots/batches', { digest });
  const upgrade = (batchId: string) => post(`/api/ots/batches/${batchId}/upgrade`, {});
  const row = (batchId: string) => sqlite.prepare('SELECT * FROM ots_batches WHERE batch_id = ?').get(batchId) as
    | { batch_id: string; digest: string; state: string; nonce: Uint8Array; submitted_at: string | null }
    | undefined;
  const attempts = (batchId: string) =>
    sqlite.prepare('SELECT kind, calendar, code FROM ots_attempts WHERE batch_id = ? ORDER BY id').all(batchId) as
      { kind: string; calendar: string; code: string }[];
  const audit = (action: string) =>
    sqlite.prepare('SELECT actor, case_code, subject FROM audit WHERE action = ? ORDER BY id').all(action) as
      { actor: string; case_code: string | null; subject: string | null }[];
  return { env, sqlite, objects, call, post, register, upgrade, row, attempts, audit };
}

afterEach(() => vi.unstubAllGlobals());

describe('configuration and input validation', () => {
  it('answers 503 ots_unavailable until calendars are deliberately configured', async () => {
    const { register } = setup({ OTS_CALENDARS: undefined });
    const { fetcher } = stubCalendars();
    const first = await register();
    expect(first.status).toBe(503);
    const second = await register();
    expect(await second.json()).toEqual({ error: 'ots_unavailable' });
    expect(fetcher).not.toHaveBeenCalled();
  });

  it('answers 503 evidence_storage_unavailable without the R2 bucket proofs live in', async () => {
    const { register } = setup({ EVIDENCE: undefined });
    stubCalendars();
    expect((await register()).status).toBe(503);
  });

  it.each(['', 'xyz', '12'.repeat(31), '12'.repeat(32) + 'g', 42])('refuses an invalid digest %j without any network', async (digest) => {
    const { register, sqlite } = setup();
    const { fetcher } = stubCalendars();
    const res = await register(digest as string);
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: 'invalid_digest' });
    expect(fetcher).not.toHaveBeenCalled();
    expect(sqlite.prepare('SELECT COUNT(*) AS n FROM ots_batches').get()).toEqual({ n: 0 });
  });
});

describe('registration and submission', () => {
  it('commits the nonce to D1, sends only the blinded digest, and returns pending', async () => {
    const { register, row, attempts, audit, objects } = setup();
    const { fetcher } = stubCalendars();
    const res = await register();
    expect(res.status).toBe(201);
    const body = (await res.json()) as { batchId: string; state: string; errors: unknown[] };
    expect(body.state).toBe('pending');
    expect(body.errors).toEqual([]);
    const batch = row(body.batchId)!;
    expect(batch.digest).toBe(DIGEST_HEX);
    expect(batch.state).toBe('pending');
    expect(batch.nonce).toHaveLength(32);
    // Only SHA-256(D || nonce) left, and the nonce in D1 is exactly what it was blinded with.
    const sent = fetcher.mock.calls[0]![1]!.body as Uint8Array;
    expect(sent).not.toEqual(DIGEST);
    expect(sent).toEqual(await sha256(new Uint8Array([...DIGEST, ...new Uint8Array(batch.nonce)])));
    // The stored proof still names D as its digest (evidence-storage key, standard .ots bytes).
    const proof = objects.get(`ots/${body.batchId}.ots`)!;
    expect(inspectOtsProof(DIGEST, proof).status).toBe('pending');
    expect(attempts(body.batchId)).toEqual([]);
    expect(audit('register_ots_batch')).toEqual([{ actor: ACTOR, case_code: null, subject: body.batchId }]);
  });

  it('replays an already-registered digest with zero network access', async () => {
    const { register, row } = setup();
    const { fetcher } = stubCalendars();
    const first = (await (await register()).json()) as { batchId: string };
    const res = await register();
    expect(res.status).toBe(200);
    const body = (await res.json()) as { batchId: string; state: string; errors: unknown[] };
    expect(body.batchId).toBe(first.batchId);
    expect(body.state).toBe('pending');
    expect(fetcher).toHaveBeenCalledTimes(1); // only the first POST submitted
    expect(row(first.batchId)!.state).toBe('pending');
  });

  it('resumes after a total outage with the same nonce, so the same blinded value is re-sent', async () => {
    const { register, row, attempts } = setup();
    const { calls } = stubCalendars({ failPost: true });
    const res = await register();
    expect(res.status).toBe(201);
    const batchId = ((await res.json()) as { batchId: string }).batchId;
    expect(row(batchId)!.state).toBe('registered');
    expect(attempts(batchId)).toEqual([{ kind: 'submit', calendar: CALENDAR, code: 'request_failed' }]);
    const blindedBefore = calls[0]!.body!;
    // Resume: re-POSTing the same digest from 'registered' re-submits with the stored nonce.
    const { calls: calls2 } = stubCalendars();
    const again = await register();
    expect(again.status).toBe(200);
    expect(row(batchId)!.state).toBe('pending');
    expect(calls2[0]!.body!).toEqual(blindedBefore); // same blinded value, not a second commitment
  });

  it('keeps a partial failure alongside the usable proof, recorded as an attempt row', async () => {
    const { register, row, attempts } = setup({ OTS_CALENDARS: `${CALENDAR},${SECOND}` });
    const { fetcher } = stubCalendars({ failUrls: [SECOND] });
    const res = await register();
    expect(res.status).toBe(201);
    const body = (await res.json()) as { batchId: string; state: string; errors: { calendar: string; code: string }[] };
    expect(body.state).toBe('pending');
    expect(body.errors).toEqual([{ calendar: SECOND, code: 'request_failed' }]);
    expect(row(body.batchId)!.state).toBe('pending');
    expect(attempts(body.batchId)).toEqual([{ kind: 'submit', calendar: SECOND, code: 'request_failed' }]);
    expect(fetcher).toHaveBeenCalledTimes(2);
  });

  it('fans out to every configured calendar and merges their pending paths', async () => {
    const { register, objects } = setup({ OTS_CALENDARS: `${CALENDAR},${SECOND}` });
    const calls: { url: string; method: string; body?: Uint8Array }[] = [];
    vi.stubGlobal('fetch', vi.fn<typeof fetch>(async (input, init) => {
      const url = input instanceof URL ? input.href : input.toString();
      calls.push({ url, method: init?.method ?? 'GET', body: init?.body ? new Uint8Array(init.body as Uint8Array) : undefined });
      return new Response(calendarBody([pending(new URL(url).origin)]));
    }));
    const res = await register();
    const body = (await res.json()) as { batchId: string; errors: unknown[] };
    expect(body.errors).toEqual([]);
    const proof = objects.get(`ots/${body.batchId}.ots`)!;
    expect(inspectOtsProof(DIGEST, proof).pendingCalendars).toEqual([`${CALENDAR}/`, `${SECOND}/`]);
    expect(calls).toHaveLength(2);
  });
});

describe('upgrades', () => {
  it('refuses to upgrade a batch that was never successfully submitted', async () => {
    const { register, upgrade } = setup();
    stubCalendars({ failPost: true });
    const batchId = ((await (await register()).json()) as { batchId: string }).batchId;
    stubCalendars({ get: [bitcoin()] });
    const res = await upgrade(batchId);
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ error: 'not_submitted' });
  });

  it('upgrades the pending path, advances to attested, and never says verified', async () => {
    const { register, upgrade, row, attempts, audit, objects, call } = setup();
    stubCalendars();
    const batchId = ((await (await register()).json()) as { batchId: string }).batchId;
    stubCalendars({ get: [bitcoin(456)] });
    const res = await upgrade(batchId);
    expect(res.status).toBe(200);
    const body = (await res.json()) as { state: string; errors: unknown[] };
    expect(body.state).toBe('attested');
    expect(body.errors).toEqual([]);
    expect(row(batchId)!.state).toBe('attested');
    // 'attested' is a claim in the stored bytes, nothing more.
    const proof = objects.get(`ots/${batchId}.ots`)!;
    const inspection = inspectOtsProof(DIGEST, proof);
    expect(inspection.status).toBe('bitcoin_attestation_present');
    expect(inspection.bitcoinHeights).toEqual([456]);
    expect(inspection.pendingCalendars).toEqual([`${CALENDAR}/`]); // earlier receipt kept (R7)
    expect(JSON.stringify(body)).not.toContain('verified');
    expect(attempts(batchId)).toEqual([]);
    expect(audit('upgrade_ots_batch')).toEqual([{ actor: ACTOR, case_code: null, subject: batchId }]);
    // The proof downloads as standard bytes, audited.
    const download = await call(`/api/ots/batches/${batchId}/proof`);
    expect(download.status).toBe(200);
    expect(new Uint8Array(await download.arrayBuffer())).toEqual(proof);
    expect(audit('download_ots_proof')).toEqual([{ actor: ACTOR, case_code: null, subject: batchId }]);
  });

  it('keeps the earlier proof and state when an upgrade fails everywhere', async () => {
    const { register, upgrade, row, attempts, objects } = setup();
    stubCalendars();
    const batchId = ((await (await register()).json()) as { batchId: string }).batchId;
    const before = new Uint8Array(objects.get(`ots/${batchId}.ots`)!);
    stubCalendars({ failGet: true });
    const res = await upgrade(batchId);
    const body = (await res.json()) as { state: string; errors: { calendar: string; code: string }[] };
    expect(body.state).toBe('pending');
    expect(body.errors).toEqual([{ calendar: CALENDAR, code: 'request_failed' }]);
    expect(row(batchId)!.state).toBe('pending');
    expect(objects.get(`ots/${batchId}.ots`)).toEqual(before);
    expect(attempts(batchId)).toEqual([{ kind: 'upgrade', calendar: CALENDAR, code: 'request_failed' }]);
  });

  it('keeps the earlier proof when an upgrade answer wants an untrusted calendar', async () => {
    const { register, upgrade, row, attempts, objects } = setup();
    stubCalendars();
    const batchId = ((await (await register()).json()) as { batchId: string }).batchId;
    const before = new Uint8Array(objects.get(`ots/${batchId}.ots`)!);
    stubCalendars({ get: [pending('https://untrusted.example')] });
    const res = await upgrade(batchId);
    const body = (await res.json()) as { state: string; errors: { calendar: string; code: string }[] };
    expect(body.state).toBe('pending');
    expect(body.errors).toEqual([{ calendar: CALENDAR, code: 'untrusted_calendar' }]);
    expect(row(batchId)!.state).toBe('pending');
    expect(objects.get(`ots/${batchId}.ots`)).toEqual(before);
    // The failure is attributed to the calendar we asked, which returned a proof wanting an untrusted upgrade.
    expect(attempts(batchId)).toEqual([{ kind: 'upgrade', calendar: CALENDAR, code: 'untrusted_calendar' }]);
  });

  it('answers 404 for an unknown batch on both routes', async () => {
    const { upgrade, call } = setup();
    stubCalendars();
    expect((await upgrade('36c1b4ab-0000-4000-8000-000000000000')).status).toBe(404);
    expect((await call('/api/ots/batches/36c1b4ab-0000-4000-8000-000000000000/proof')).status).toBe(404);
  });

  it('lists batches with their state and recent attempts', async () => {
    const { call, register } = setup();
    stubCalendars({ failPost: true });
    await register();
    const res = await call('/api/ots/batches');
    expect(res.status).toBe(200);
    const body = (await res.json()) as { batches: { digest: string; state: string; attempts: { kind: string; at: string; calendar: string; code: string }[] }[] };
    expect(body.batches).toHaveLength(1);
    expect(body.batches[0]!.digest).toBe(DIGEST_HEX);
    expect(body.batches[0]!.state).toBe('registered');
    expect(body.batches[0]!.attempts).toHaveLength(1);
    expect(body.batches[0]!.attempts[0]).toMatchObject({ kind: 'submit', calendar: CALENDAR, code: 'request_failed' });
    expect(body.batches[0]!.attempts[0]!.at).toEqual(expect.any(String));
  });
});

describe('the cron seam', () => {
  it('upgrades pending batches without an HTTP actor, and records no upgrade audit rows', async () => {
    const { env, sqlite } = setup();
    stubCalendars();
    const register0 = createAdminApp();
    const res = await register0.request(
      'http://localhost/api/ots/batches',
      { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ digest: DIGEST_HEX }) },
      env,
    );
    const batchId = ((await res.json()) as { batchId: string }).batchId;
    stubCalendars({ get: [bitcoin(789)] });
    const result = await runOtsUpgrades(env);
    expect(result).toMatchObject({ upgraded: 1, failed: 0, busy: 0, stuckRegistered: 0 });
    expect(sqlite.prepare('SELECT state FROM ots_batches').get()).toEqual({ state: 'attested' });
    expect(sqlite.prepare("SELECT COUNT(*) AS n FROM audit WHERE action = 'upgrade_ots_batch'").get()).toEqual({ n: 0 });
    expect(sqlite.prepare('SELECT upgraded, failed, busy, stuck_registered, reason FROM ots_runs').get()).toEqual({
      upgraded: 1, failed: 0, busy: 0, stuck_registered: 0, reason: null,
    });
    // The claim is released when the upgrade ends.
    expect(sqlite.prepare('SELECT claimed_until FROM ots_batches').get()).toEqual({ claimed_until: null });
  });

  it('reports why it did nothing when the feature is off or storage is missing', async () => {
    const { env, sqlite } = setup({ OTS_CALENDARS: undefined });
    expect(await runOtsUpgrades(env)).toMatchObject({ upgraded: 0, failed: 0, reason: 'ots_unavailable' });
    // A misconfigured Worker is a visible heartbeat reason, not silence.
    expect(sqlite.prepare('SELECT reason FROM ots_runs').get()).toEqual({ reason: 'ots_unavailable' });
    const { env: noStorage } = setup({ EVIDENCE: undefined });
    expect(await runOtsUpgrades(noStorage)).toMatchObject({ upgraded: 0, failed: 0, reason: 'evidence_storage_unavailable' });
  });
});

describe('the hardened loop', () => {
  it('treats an attested batch as terminal: no re-polling, no failure rows', async () => {
    const { env, sqlite, register } = setup();
    stubCalendars();
    await register();
    stubCalendars({ get: [bitcoin()] });
    expect(await runOtsUpgrades(env)).toMatchObject({ upgraded: 1, failed: 0 });
    const { fetcher } = stubCalendars({ get: [bitcoin()] });
    expect(await runOtsUpgrades(env)).toMatchObject({ upgraded: 0, failed: 0, busy: 0 });
    expect(fetcher).not.toHaveBeenCalled();
    expect(sqlite.prepare('SELECT COUNT(*) AS n FROM ots_attempts').get()).toEqual({ n: 0 });
    expect(sqlite.prepare('SELECT state FROM ots_batches').get()).toEqual({ state: 'attested' });
  });

  it('steps aside from a batch another writer owns, and takes it once the claim is stale', async () => {
    const { env, sqlite, register, upgrade, audit } = setup();
    stubCalendars();
    await register();
    const batchId = (sqlite.prepare('SELECT batch_id FROM ots_batches').get() as { batch_id: string }).batch_id;
    sqlite.prepare('UPDATE ots_batches SET claimed_until = ? WHERE batch_id = ?')
      .run(new Date(Date.now() + 120_000).toISOString(), batchId);
    const busy = await upgrade(batchId);
    expect(busy.status).toBe(409);
    expect(await busy.json()).toEqual({ error: 'batch_busy' });
    expect(audit('upgrade_ots_batch')).toEqual([]); // a claim refusal is not an upgrade attempt
    expect(await runOtsUpgrades(env)).toMatchObject({ upgraded: 0, failed: 0, busy: 1 });
    // Crashed writer: the claim goes stale and the next run owns the batch.
    sqlite.prepare('UPDATE ots_batches SET claimed_until = ? WHERE batch_id = ?')
      .run(new Date(Date.now() - 1_000).toISOString(), batchId);
    stubCalendars({ get: [bitcoin()] });
    expect(await runOtsUpgrades(env)).toMatchObject({ upgraded: 1, failed: 0 });
    expect(sqlite.prepare('SELECT state FROM ots_batches').get()).toEqual({ state: 'attested' });
  });

  it('backs off real failures, never waiting, and counts stuck registrations', async () => {
    const { env, sqlite, register } = setup();
    stubCalendars();
    await register();
    stubCalendars({ failGet: true });
    await runOtsUpgrades(env);
    let row = sqlite.prepare('SELECT backoff_ms, next_try_at FROM ots_batches').get() as { backoff_ms: number; next_try_at: string };
    expect(row.backoff_ms).toBe(3_600_000); // real errors double from one hour
    expect(new Date(row.next_try_at).getTime()).toBeGreaterThan(Date.now());
    const { fetcher } = stubCalendars({ failGet: true });
    expect(await runOtsUpgrades(env)).toMatchObject({ upgraded: 0, failed: 0, busy: 0 }); // backoff skips it
    expect(fetcher).not.toHaveBeenCalled();
    // Waiting (a calendar 404) is a row, not a failure: no extra backoff, nothing to step aside from.
    sqlite.prepare('UPDATE ots_batches SET next_try_at = NULL').run();
    stubCalendars({ notFoundGet: true });
    expect(await runOtsUpgrades(env)).toMatchObject({ upgraded: 1, failed: 0 });
    expect(sqlite.prepare('SELECT code FROM ots_attempts ORDER BY id DESC LIMIT 1').get()).toEqual({ code: 'not_found' });
    expect(sqlite.prepare('SELECT backoff_ms FROM ots_batches').get()).toEqual({ backoff_ms: null });
    // Stuck: registered over an hour with nothing accepted anywhere. Only staff can resume those.
    sqlite.prepare("UPDATE ots_batches SET state = 'registered', updated_at = ?").run(new Date(Date.now() - 7_200_000).toISOString());
    expect(await runOtsUpgrades(env)).toMatchObject({ upgraded: 0, failed: 0, stuckRegistered: 1 });
  });

  it('prunes attempts to the most recent ones per batch', async () => {
    const { env, sqlite, register } = setup();
    stubCalendars({ failGet: true });
    await register();
    const batchId = (sqlite.prepare('SELECT batch_id FROM ots_batches').get() as { batch_id: string }).batch_id;
    for (let i = 0; i < 105; i++) {
      sqlite.prepare('INSERT INTO ots_attempts (batch_id, kind, at, calendar, code) VALUES (?, ?, ?, ?, ?)')
        .run(batchId, 'upgrade', new Date(Date.now() + i).toISOString(), CALENDAR, 'request_failed');
    }
    await runOtsUpgrades(env);
    expect(sqlite.prepare('SELECT COUNT(*) AS n FROM ots_attempts').get()).toEqual({ n: 100 });
  });
});
