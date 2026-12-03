import { AdminCaseListSchema, AuditListSchema, CaseStatusSchema, openJson, sealJson, type OrgPublicKey, type Submission } from '@legalpuente/schema';
import { beforeAll, describe, expect, it } from 'vitest';
import { createAdminApp } from '../src/admin';
import { createPublicApp } from '../src/public';
import { fakeEnv } from './fakes';

let testimonyKey: OrgPublicKey;
let testimonyPrivate: JsonWebKey;

beforeAll(async () => {
  const pair = (await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits'])) as CryptoKeyPair;
  const jwk = await crypto.subtle.exportKey('jwk', pair.publicKey);
  testimonyKey = { kid: 'test-testimony', jwk: { kty: 'EC', crv: 'P-256', x: jwk.x!, y: jwk.y! } };
  testimonyPrivate = await crypto.subtle.exportKey('jwk', pair.privateKey);
});

const SECRET = 'abandon ability able about above';

async function submission(overrides: Partial<Submission> = {}): Promise<Submission> {
  return {
    schemaVersion: 2,
    clientSubmissionId: crypto.randomUUID(),
    submittedAt: new Date().toISOString(),
    testimony: await sealJson(testimonyKey, { story: 'sealed' }),
    consentSignature: await sealJson(testimonyKey, { name: 'sealed' }),
    identity: null,
    evidenceUploadIds: [],
    statusSecret: SECRET,
    ...overrides,
  };
}

function setup(adminEnv: Partial<Parameters<typeof fakeEnv>[0]> = { DEV_ADMIN_EMAIL: 'staff@example.org' }) {
  const { env, sqlite } = fakeEnv(adminEnv);
  const pub = createPublicApp();
  const admin = createAdminApp();
  const call = (app: typeof pub | typeof admin, path: string, init: RequestInit = {}) =>
    app.request(`http://localhost${path}`, init, env);
  const submit = (body: unknown) =>
    call(pub, '/v1/submissions', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  const status = (code: string, secret: string) => call(pub, `/v1/cases/${code}/status`, { headers: { 'x-case-secret': secret } });
  const upload = (bytes: Uint8Array<ArrayBuffer>) =>
    call(pub, '/v1/evidence', { method: 'POST', headers: { 'content-type': 'application/octet-stream' }, body: bytes });
  return { env, sqlite, pub, admin, call, submit, status, upload };
}

describe('public ingestion API', () => {
  it('returns the same receipt when a submission is retried', async () => {
    const { submit } = setup();
    const body = await submission();
    const first = await submit(body);
    const retry = await submit(body);
    expect(first.status).toBe(201);
    expect(retry.status).toBe(200);
    expect(await retry.json()).toEqual(await first.json());
  });

  it('rejects any extra plaintext field', async () => {
    const { submit } = setup();
    const res = await submit({ ...(await submission()), story: 'plaintext testimony' });
    expect(res.status).toBe(400);
  });

  it('stores only a hash of the status secret and answers status checks with it', async () => {
    const { submit, status, sqlite } = setup();
    const { caseCode } = (await (await submit(await submission())).json()) as { caseCode: string };
    const row = sqlite.prepare('SELECT secret_hash FROM cases').get() as { secret_hash: string };
    expect(row.secret_hash).not.toContain(SECRET);

    const ok = await status(caseCode, SECRET);
    expect(CaseStatusSchema.parse(await ok.json()).status).toBe('received');
    expect((await status(caseCode, 'wrong phrase entirely')).status).toBe(404);
    expect((await status('LP-0000-0000', SECRET)).status).toBe(404);
  });

  it('locks status checks for a case after 10 wrong phrases in an hour', async () => {
    const { submit, status } = setup();
    const { caseCode } = (await (await submit(await submission())).json()) as { caseCode: string };
    for (let i = 0; i < 10; i++) expect((await status(caseCode, `wrong ${i}`)).status).toBe(404);
    expect((await status(caseCode, SECRET)).status).toBe(429);
  });

  it('links uploaded evidence to exactly one case', async () => {
    const { submit, upload, sqlite } = setup();
    const { uploadId } = (await (await upload(new Uint8Array([1, 2, 3]))).json()) as { uploadId: string };
    expect((await submit(await submission({ evidenceUploadIds: [uploadId] }))).status).toBe(201);
    expect(sqlite.prepare('SELECT case_code FROM evidence').get()).toMatchObject({ case_code: expect.stringMatching(/^LP-/) });
    // Reusing an upload already linked to a case, or an id that was never uploaded, is refused.
    expect((await submit(await submission({ evidenceUploadIds: [uploadId] }))).status).toBe(400);
    expect((await submit(await submission({ evidenceUploadIds: ['never-uploaded'] }))).status).toBe(400);
  });

  it('answers 503 for evidence while file storage is not enabled', async () => {
    const { call, pub } = setup({ EVIDENCE: undefined });
    const res = await call(pub, '/v1/evidence', { method: 'POST', body: new Uint8Array([1]) });
    expect(res.status).toBe(503);
  });
});

describe('admin API', () => {
  it('refuses every request when Cloudflare Access is not configured', async () => {
    const { call, admin } = setup({});
    expect((await call(admin, '/api/cases')).status).toBe(401);
  });

  it('refuses a forged Access token', async () => {
    const { call, admin } = setup({ ACCESS_TEAM_DOMAIN: 'example.cloudflareaccess.com', ACCESS_AUD: 'aud' });
    const res = await call(admin, '/api/cases', { headers: { 'cf-access-jwt-assertion': 'e30.e30.forged' } });
    expect(res.status).toBe(401);
  });

  it('lists sealed cases without identity material, and audits identity reveals', async () => {
    const { submit, call, admin } = setup();
    const { caseCode } = (await (await submit(await submission())).json()) as { caseCode: string };

    const list = AdminCaseListSchema.parse(await (await call(admin, '/api/cases')).json());
    expect(list.cases).toHaveLength(1);
    expect(list.cases[0]).not.toHaveProperty('consentSignature');
    expect(await openJson(testimonyPrivate, list.cases[0]!.testimony)).toEqual({ story: 'sealed' });

    expect((await call(admin, `/api/cases/${caseCode}/identity`)).status).toBe(200);
    const audit = AuditListSchema.parse(await (await call(admin, `/api/audit?case=${caseCode}`)).json());
    expect(audit.entries.map((e) => e.action)).toContain('reveal_identity');
    expect(audit.entries[0]!.actor).toBe('staff@example.org');
  });

  it('sends a status change and message to the person', async () => {
    const { submit, status, call, admin } = setup();
    const { caseCode } = (await (await submit(await submission())).json()) as { caseCode: string };
    const res = await call(admin, `/api/cases/${caseCode}/status`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ status: 'needs_information', message: 'Necesitamos una fecha aproximada.' }),
    });
    expect(res.status).toBe(200);
    const seen = CaseStatusSchema.parse(await (await status(caseCode, SECRET)).json());
    expect(seen.status).toBe('needs_information');
    expect(seen.messages.map((m) => m.body)).toEqual(['Necesitamos una fecha aproximada.']);
  });

  it('stores staff work only as a sealed box', async () => {
    const { submit, call, admin, sqlite } = setup();
    const { caseCode } = (await (await submit(await submission())).json()) as { caseCode: string };
    const work = await sealJson(testimonyKey, { notes: 'observación de la entrevistadora' });
    const res = await call(admin, `/api/cases/${caseCode}/work`, {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ work }),
    });
    expect(res.status).toBe(200);
    expect(JSON.stringify(sqlite.prepare('SELECT * FROM cases').get())).not.toContain('observación');
    const bad = await call(admin, `/api/cases/${caseCode}/work`, {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ work: { notes: 'plaintext' } }),
    });
    expect(bad.status).toBe(400);
  });
});
