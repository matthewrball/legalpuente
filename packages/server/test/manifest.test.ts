/**
 * The case manifest flows (A2), end to end over the real public and admin apps with the in-memory D1/R2
 * fakes: intake registers every sealed object's exact stored bytes in the case's first manifest, additions
 * get their own, and a sealed work save appends a revision that never replaces anything. All data is
 * fictional; nothing here is 'verified', and no digest ever leaves the system.
 */
import { MANIFEST_PROTOCOL_VERSION, sealJson, type OrgPublicKey, type Submission } from '@legalpuente/schema';
import { beforeAll, describe, expect, it } from 'vitest';
import { canonicalJson } from '../src/batch';
import { createAdminApp } from '../src/admin';
import { createPublicApp } from '../src/public';
import { fakeEnv } from './fakes';

interface ManifestRow {
  id: number;
  case_code: string;
  revision: number;
  m: string;
  leaf: string;
  built_at: string;
  built_by: string | null;
}

interface ManifestRecord {
  version: number;
  caseCode: string;
  revision: number;
  objects: { objectId: string; role: string; byteLength: number; sha256: string }[];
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
const concatBytes = (parts: Uint8Array<ArrayBuffer>[]): Uint8Array<ArrayBuffer> => {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
};
const sha256HexOf = async (bytes: Uint8Array<ArrayBuffer>) =>
  Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)), (b) => b.toString(16).padStart(2, '0')).join('');
const sha256OfText = (text: string) => sha256HexOf(enc.encode(text));

function setup(adminEnv: Partial<Parameters<typeof fakeEnv>[0]> = { DEV_ADMIN_EMAIL: 'staff@example.org' }) {
  const { env, sqlite, objects } = fakeEnv(adminEnv);
  const pub = createPublicApp();
  const admin = createAdminApp();
  const call = (app: typeof pub | typeof admin, path: string, init: RequestInit = {}) =>
    app.request(`http://localhost${path}`, init, env);
  const post = (path: string, body: unknown) =>
    call(pub, path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  const submit = (body: unknown) => post('/v1/submissions', body);
  const add = (body: unknown) => post('/v1/additions', body);
  const upload = (bytes: Uint8Array<ArrayBuffer>) =>
    call(pub, '/v1/evidence', { method: 'POST', headers: { 'content-type': 'application/octet-stream' }, body: bytes });
  const sent = async (overrides: Partial<Submission> = {}) => {
    const body = await submission(overrides);
    const res = await submit(body);
    expect(res.status).toBe(201);
    const { caseCode } = (await res.json()) as { caseCode: string };
    return { caseCode, number: body.confirmationNumber, body };
  };
  const putWork = (code: string, work: unknown) =>
    call(admin, `/api/cases/${code}/work`, { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ work }) });
  const manifests = (code: string) =>
    sqlite.prepare('SELECT * FROM case_manifests WHERE case_code = ? ORDER BY revision').all(code) as unknown as ManifestRow[];
  const allManifests = () => sqlite.prepare('SELECT * FROM case_manifests').all() as unknown as ManifestRow[];
  return { env, sqlite, objects, pub, admin, call, post, submit, add, upload, sent, putWork, manifests, allManifests };
}

describe('intake registers a case manifest', () => {
  it('commits every sealed object, hashed over its exact stored bytes, in the case\'s insert transaction', async () => {
    const { sent, upload, sqlite } = setup();
    const first = (await (await upload(new Uint8Array([1, 2, 3]))).json()) as { uploadId: string };
    const second = (await (await upload(new Uint8Array([4]))).json()) as { uploadId: string };
    const identity = await sealJson(testimonyKey, { details: 'sealed' });
    const { caseCode, body } = await sent({ identity, evidenceUploadIds: [first.uploadId, second.uploadId] });

    const rows = sqlite.prepare('SELECT * FROM case_manifests').all() as unknown as ManifestRow[];
    expect(rows).toHaveLength(1);
    const row = rows[0]!;
    expect(row.case_code).toBe(caseCode);
    expect(row.revision).toBe(0);
    expect(row.built_by).toBe(null);
    expect(row.built_at).toBe((sqlite.prepare('SELECT received_at FROM cases WHERE case_code = ?').get(caseCode) as { received_at: string }).received_at);

    const record = JSON.parse(row.m) as ManifestRecord;
    expect(record.version).toBe(MANIFEST_PROTOCOL_VERSION);
    expect(record.caseCode).toBe(caseCode);
    expect(record.revision).toBe(0);
    // Evidence is ordered by object id ascending, whatever order the submission carried; columns follow.
    expect(record.objects.map((o) => o.role)).toEqual(['evidence', 'evidence', 'testimony', 'consent', 'identity']);
    expect(record.objects.filter((o) => o.role === 'evidence').map((o) => o.objectId)).toEqual([second.uploadId, first.uploadId].sort());
    for (const [id, bytes] of [
      [second.uploadId, new Uint8Array([4])],
      [first.uploadId, new Uint8Array([1, 2, 3])],
    ] as const) {
      const object = record.objects.find((o) => o.objectId === id)!;
      expect(object.byteLength).toBe(bytes.length);
      expect(object.sha256).toBe(await sha256HexOf(bytes));
    }
    // Column objects hash the exact stored text — the same string the row kept, not a later reserialization.
    expect(record.objects.find((o) => o.role === 'testimony')!.sha256).toBe(await sha256OfText(JSON.stringify(body.testimony)));
    expect(record.objects.find((o) => o.role === 'consent')!.sha256).toBe(await sha256OfText(JSON.stringify(body.consentSignature)));
    expect(record.objects.find((o) => o.role === 'identity')!.sha256).toBe(await sha256OfText(JSON.stringify(identity)));
    expect(record.objects.find((o) => o.role === 'testimony')!.byteLength).toBe(JSON.stringify(body.testimony).length);
    // The stored bytes are the canonical record, and the leaf is their 0x00-prefixed hash.
    expect(row.m).toBe(canonicalJson(record as unknown as Parameters<typeof canonicalJson>[0]));
    expect(row.leaf).toBe(await sha256HexOf(concatBytes([new Uint8Array([0x00]), enc.encode(row.m)])));
  });

  it('registers no identity object when the person left none, and needs no storage without evidence', async () => {
    const { sent, sqlite } = setup({ EVIDENCE: undefined, DEV_ADMIN_EMAIL: 'staff@example.org' });
    const { caseCode } = await sent();
    const record = JSON.parse((sqlite.prepare('SELECT m FROM case_manifests').get() as { m: string }).m) as ManifestRecord;
    expect(record.caseCode).toBe(caseCode);
    expect(record.objects.map((o) => o.role)).toEqual(['testimony', 'consent']);
  });

  it('stores nothing when the stored objects cannot all be read: no case without its manifest', async () => {
    const noStorage = setup({ EVIDENCE: undefined, DEV_ADMIN_EMAIL: 'staff@example.org' });
    noStorage.sqlite.prepare("INSERT INTO evidence (upload_id, size, uploaded_at) VALUES ('gone-id', 3, '2026-01-01')").run();
    const res = await noStorage.submit(await submission({ evidenceUploadIds: ['gone-id'] }));
    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ error: 'evidence_storage_unavailable' });
    expect(noStorage.sqlite.prepare('SELECT COUNT(*) AS n FROM cases').get()).toEqual({ n: 0 });
    expect(noStorage.sqlite.prepare('SELECT COUNT(*) AS n FROM evidence WHERE case_code IS NULL').get()).toEqual({ n: 1 });

    const unreadable = setup();
    const { uploadId } = (await (await unreadable.upload(new Uint8Array([1]))).json()) as { uploadId: string };
    unreadable.objects.delete(`evidence/${uploadId}`);
    const missing = await unreadable.submit(await submission({ evidenceUploadIds: [uploadId] }));
    expect(missing.status).toBe(503);
    expect(await missing.json()).toEqual({ error: 'evidence_mismatch' });
    expect(unreadable.sqlite.prepare('SELECT COUNT(*) AS n FROM cases').get()).toEqual({ n: 0 });
    expect(unreadable.sqlite.prepare('SELECT COUNT(*) AS n FROM case_manifests').get()).toEqual({ n: 0 });
  });

  it('never rebuilds a manifest on a retried submission', async () => {
    const { submit, sqlite } = setup();
    const body = await submission();
    expect((await submit(body)).status).toBe(201);
    expect((await submit(body)).status).toBe(200);
    expect(sqlite.prepare('SELECT COUNT(*) AS n FROM case_manifests').get()).toEqual({ n: 1 });
  });

  it('gives an addition its own manifest, leaves the original\'s untouched, and refuses to half-register', async () => {
    const { sent, add, submit, upload, allManifests } = setup();
    const originalUpload = (await (await upload(new Uint8Array([1]))).json()) as { uploadId: string };
    const original = await sent({ evidenceUploadIds: [originalUpload.uploadId] });
    const originalRow = allManifests()[0]!;

    const { uploadId } = (await (await upload(new Uint8Array([2]))).json()) as { uploadId: string };
    const addition = await add(await submission({ confirmationNumber: original.number, evidenceUploadIds: [uploadId] }));
    expect(addition.status).toBe(201);
    const additionCode = ((await addition.json()) as { caseCode: string }).caseCode;

    expect(allManifests()).toHaveLength(2);
    const additionRecord = JSON.parse(allManifests().find((r) => r.case_code === additionCode)!.m) as ManifestRecord;
    expect(additionRecord.objects.map((o) => o.role)).toEqual(['evidence', 'testimony', 'consent']);
    expect(additionRecord.objects.find((o) => o.role === 'evidence')!.objectId).toBe(uploadId);
    expect(allManifests().find((r) => r.case_code === original.caseCode)).toEqual(originalRow);

    // A submission id already used by a case cannot be added to this one: 409, nothing registered for it.
    const stranger = await submission();
    expect((await submit(stranger)).status).toBe(201);
    expect(allManifests()).toHaveLength(3);
    const refused = await add({ ...stranger, confirmationNumber: original.number });
    expect(refused.status).toBe(409);
    expect(allManifests()).toHaveLength(3);
  });
});

describe('sealed work appends manifest revisions', () => {
  it('registers the full object set with the new work text, and never replaces an earlier revision', async () => {
    const { sent, putWork, manifests } = setup();
    const { caseCode } = await sent();
    const first = await sealJson(testimonyKey, { notes: 'primera observación' });
    expect((await putWork(caseCode, first)).status).toBe(200);

    let rows = manifests(caseCode);
    expect(rows.map((r) => [r.revision, r.built_by])).toEqual([[0, null], [1, 'staff@example.org']]);
    const revision1 = rows[1]!;
    const record1 = JSON.parse(revision1.m) as ManifestRecord;
    expect(record1.objects.map((o) => o.role)).toEqual(['testimony', 'consent', 'work']);
    expect(record1.objects.find((o) => o.role === 'work')!.sha256).toBe(await sha256OfText(JSON.stringify(first)));
    expect(record1.objects.find((o) => o.role === 'work')!.byteLength).toBe(JSON.stringify(first).length);
    // The columns were already committed at intake; the revision carries the same digests.
    const record0 = JSON.parse(rows[0]!.m) as ManifestRecord;
    expect(record1.objects.find((o) => o.role === 'testimony')!.sha256).toBe(record0.objects.find((o) => o.role === 'testimony')!.sha256);

    // Saving the same bytes again changes only the column's bookkeeping, not the manifest history.
    expect((await putWork(caseCode, first)).status).toBe(200);
    expect(manifests(caseCode)).toHaveLength(2);

    // Different bytes: a new revision, and the old one keeps the digests of the bytes it registered.
    const second = await sealJson(testimonyKey, { notes: 'segunda observación' });
    const secondSave = await putWork(caseCode, second);
    expect(secondSave.status).toBe(200);
    expect(Object.keys(await secondSave.json()).sort()).toEqual(['workUpdatedAt', 'workUpdatedBy']);
    rows = manifests(caseCode);
    expect(rows.map((r) => r.revision)).toEqual([0, 1, 2]);
    expect(rows[1]!).toEqual(revision1);
    const record2 = JSON.parse(rows[2]!.m) as ManifestRecord;
    expect(record2.objects.find((o) => o.role === 'work')!.sha256).toBe(await sha256OfText(JSON.stringify(second)));
    expect(record2.objects.find((o) => o.role === 'work')!.sha256).not.toBe(record1.objects.find((o) => o.role === 'work')!.sha256);
  });

  it('hashes the R2 evidence bytes into a work revision as they are stored', async () => {
    const { sent, putWork, manifests, upload } = setup();
    const { uploadId } = (await (await upload(new Uint8Array([5, 6]))).json()) as { uploadId: string };
    const { caseCode } = await sent({ evidenceUploadIds: [uploadId] });
    const work = await sealJson(testimonyKey, { notes: 'con evidencia' });
    expect((await putWork(caseCode, work)).status).toBe(200);
    const record = JSON.parse(manifests(caseCode)[1]!.m) as ManifestRecord;
    expect(record.objects.map((o) => o.role)).toEqual(['evidence', 'testimony', 'consent', 'work']);
    expect(record.objects.find((o) => o.role === 'evidence')!.sha256).toBe(await sha256HexOf(new Uint8Array([5, 6])));
  });

  it('registers revision 0 for a case that predates the manifest table, at its first work save', async () => {
    const { sent, putWork, manifests, sqlite } = setup();
    const { caseCode } = await sent();
    sqlite.prepare('DELETE FROM case_manifests').run();
    const work = await sealJson(testimonyKey, { notes: 'caso antiguo' });
    expect((await putWork(caseCode, work)).status).toBe(200);
    const rows = manifests(caseCode);
    expect(rows.map((r) => [r.revision, r.built_by])).toEqual([[0, 'staff@example.org']]);
    expect((JSON.parse(rows[0]!.m) as ManifestRecord).objects.map((o) => o.role)).toEqual(['testimony', 'consent', 'work']);
  });

  it('registers nothing for a save that keeps losing the race, and answers 409 work_changed', async () => {
    const t = setup();
    const { caseCode } = await t.sent();
    // A concurrent writer commits between every read and every batch: the fake runs each statement
    // synchronously, so racing here means mutating the row just before the batch runs — exactly the
    // read-then-lose-the-update window the real serializer produces.
    const realBatch = t.env.DB.batch.bind(t.env.DB);
    let races = 0;
    t.env.DB.batch = (statements) => {
      races++;
      t.sqlite
        .prepare('UPDATE cases SET work = ?, work_updated_at = ?, work_updated_by = ? WHERE case_code = ?')
        .run(JSON.stringify({ racer: races }), `2026-01-01T00:00:0${races}.000Z`, 'racer@example.org', caseCode);
      return realBatch(statements);
    };
    const res = await t.putWork(caseCode, await sealJson(testimonyKey, { notes: 'lento' }));
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ error: 'work_changed' });
    expect(races).toBe(3);
    // Nothing of ours was stored — and, the honest part, nothing was registered either: a revision for
    // work bytes that were never saved would be a custody claim with no custody.
    expect(t.sqlite.prepare('SELECT work_updated_by FROM cases WHERE case_code = ?').get(caseCode)).toEqual({ work_updated_by: 'racer@example.org' });
    expect(t.manifests(caseCode)).toHaveLength(1);
    expect(t.sqlite.prepare('SELECT COUNT(*) AS n FROM audit').get()).toEqual({ n: 0 });
  });

  it('lets two saves of the same bytes race: one registers, the other rolls back and bookkeeps', async () => {
    const t = setup();
    const { caseCode } = await t.sent();
    const work = await sealJson(testimonyKey, { notes: 'a la vez' });
    const [first, second] = await Promise.all([t.putWork(caseCode, work), t.putWork(caseCode, work)]);
    // Both read the same empty work column, so both build revision 1; the batches serialize, one
    // commits it, and the other's conditional insert (or the unique constraint) rolls its whole
    // batch back. Whichever loses re-reads, finds its own bytes already saved, and bookkeeps.
    expect([first.status, second.status]).toEqual([200, 200]);
    const rows = t.manifests(caseCode);
    expect(rows.map((r) => [r.revision, r.built_by])).toEqual([[0, null], [1, 'staff@example.org']]);
    expect(t.sqlite.prepare('SELECT work FROM cases WHERE case_code = ?').get(caseCode)).toEqual({ work: JSON.stringify(work) });
    expect(t.sqlite.prepare('SELECT COUNT(*) AS n FROM audit').get()).toEqual({ n: 2 });
  });

  it('registers nothing for a save whose identical bytes another save committed between its reads', async () => {
    const t = setup();
    const { caseCode } = await t.sent();
    const work = await sealJson(testimonyKey, { notes: 'entre lecturas' });
    // Forces the interleaving deterministically: the loser reads the case (work still empty), then the
    // winner's whole save of the same bytes commits revision 1, then the loser reads MAX(revision) and
    // builds revision 2. Its update matches nothing; its insert must not register a revision anyway.
    const realPrepare = t.env.DB.prepare.bind(t.env.DB);
    let interleaved = false;
    let winner: Response | undefined;
    t.env.DB.prepare = ((query: string) => {
      const statement = realPrepare(query);
      if (interleaved || !query.includes('MAX(revision)')) return statement;
      return {
        ...statement,
        bind: (...params: unknown[]) => {
          const bound = statement.bind(...params);
          return {
            ...bound,
            first: async () => {
              interleaved = true;
              winner = await t.putWork(caseCode, work);
              return bound.first();
            },
          };
        },
      };
    }) as typeof t.env.DB.prepare;
    const loser = await t.putWork(caseCode, work);
    expect(winner?.status).toBe(200);
    expect(loser.status).toBe(200);
    expect(t.manifests(caseCode).map((r) => [r.revision, r.built_by])).toEqual([[0, null], [1, 'staff@example.org']]);
    expect(t.sqlite.prepare('SELECT work FROM cases WHERE case_code = ?').get(caseCode)).toEqual({ work: JSON.stringify(work) });
    expect(t.sqlite.prepare('SELECT COUNT(*) AS n FROM audit').get()).toEqual({ n: 2 });
  });

  it('saves nothing when the stored objects cannot be read', async () => {
    const withoutStorage = setup();
    const { caseCode } = await withoutStorage.sent();
    withoutStorage.env.EVIDENCE = undefined;
    // No evidence rows: the columns alone are enough, nothing is missing.
    expect((await withoutStorage.putWork(caseCode, await sealJson(testimonyKey, { notes: 'sin lectura' }))).status).toBe(200);

    const unreadable = setup();
    const { uploadId } = (await (await unreadable.upload(new Uint8Array([1]))).json()) as { uploadId: string };
    const { caseCode: withEvidence } = await unreadable.sent({ evidenceUploadIds: [uploadId] });
    const rowsBefore = unreadable.manifests(withEvidence).length;
    unreadable.objects.delete(`evidence/${uploadId}`);
    const refused = await unreadable.putWork(withEvidence, await sealJson(testimonyKey, { notes: 'x' }));
    expect(refused.status).toBe(503);
    expect(await refused.json()).toEqual({ error: 'evidence_mismatch' });
    expect(unreadable.sqlite.prepare('SELECT work FROM cases WHERE case_code = ?').get(withEvidence)).toEqual({ work: null });
    expect(unreadable.manifests(withEvidence)).toHaveLength(rowsBefore);
  });

  it('writes no audit rows for the manifest itself', async () => {
    const { sent, putWork, sqlite } = setup();
    const { caseCode } = await sent();
    expect((await putWork(caseCode, await sealJson(testimonyKey, { notes: 'x' }))).status).toBe(200);
    expect(sqlite.prepare('SELECT COUNT(*) AS n FROM audit').get()).toEqual({ n: 1 });
    expect(sqlite.prepare('SELECT action FROM audit').get()).toEqual({ action: 'save_work' });
  });
});
