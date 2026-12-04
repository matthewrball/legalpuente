import {
  AdminCaseListSchema,
  AuditListSchema,
  CaseStatusSchema,
  memberKeyId,
  openJson,
  sealJson,
  StaffListSchema,
  StaffMeSchema,
  type OrgPublicKey,
  type Submission,
} from '@legalpuente/schema';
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

describe('staff passkeys', () => {
  /** A member enrollment with its own key pair; the key id is derived from the public key. */
  async function enrollment() {
    const pair = (await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits'])) as CryptoKeyPair;
    const jwk = await crypto.subtle.exportKey('jwk', pair.publicKey);
    const publicJwk = { kty: 'EC' as const, crv: 'P-256' as const, x: jwk.x!, y: jwk.y! };
    return { credentialId: 'Y3JlZA', prfSalt: 'c2FsdA', kid: await memberKeyId(publicJwk), publicJwk, wrappedKey: { iv: 'aXY', ct: 'Y3Q' } };
  }
  const sealedFor = (kid: string) => sealJson({ kid, jwk: testimonyKey.jwk }, { kid: 'org-key', role: 'testimony' });

  /** holder@example.org is the configured key admin; everyone else starts with no authority. */
  async function staffSetup() {
    const s = setup({ DEV_ADMIN_EMAIL: 'holder@example.org', KEY_ADMINS: 'Holder@example.org' });
    const as = (email: string) => {
      s.env.DEV_ADMIN_EMAIL = email;
    };
    const send = (method: string, path: string, body?: unknown) =>
      s.call(s.admin, path, { method, headers: { 'content-type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });
    const kids: Record<string, string> = {};
    const enroll = async (email: string) => {
      as(email);
      const e = await enrollment();
      expect((await send('PUT', '/api/staff/me', e)).status).toBe(200);
      kids[email] = e.kid;
    };
    const grant = async (email: string, role: string) =>
      (await send('PUT', `/api/staff/${encodeURIComponent(email)}/grants/${role}`, { sealed: await sealedFor(kids[email]!) })).status;
    const roles = async () => {
      const { members } = StaffListSchema.parse(await (await s.call(s.admin, '/api/staff')).json());
      return Object.fromEntries(members.map((m) => [m.email, m.roles.map((r) => r.role).sort()]));
    };
    return { ...s, as, send, enroll, grant, roles, kids };
  }

  it('lets the key admin save their key, then grant others; members without the role cannot', async () => {
    const { as, send, call, admin, enroll, grant, kids } = await staffSetup();
    await enroll('holder@example.org');
    await enroll('new@example.org');

    as('holder@example.org');
    expect(await grant('holder@example.org', 'testimony')).toBe(200);
    // Sealed to someone else's key id: refused, so a grant can never be unreadable by its recipient.
    expect((await send('PUT', '/api/staff/new%40example.org/grants/testimony', { sealed: await sealedFor(kids['holder@example.org']!) })).status).toBe(400);
    expect(await grant('new@example.org', 'testimony')).toBe(200);
    expect((await send('PUT', '/api/staff/nobody%40example.org/grants/testimony', { sealed: await sealedFor('member-0000000000000002') })).status).toBe(404);

    as('new@example.org');
    const me = StaffMeSchema.parse(await (await call(admin, '/api/staff/me')).json());
    expect(me.grants.map((g) => [g.role, g.grantedBy])).toEqual([['testimony', 'holder@example.org']]);
    // Granted Casos, a member may save it again for themselves, but cannot hand out Identidades.
    expect(await grant('new@example.org', 'testimony')).toBe(200);
    expect(await grant('new@example.org', 'identity')).toBe(403);
    expect(await grant('holder@example.org', 'identity')).toBe(403);

    const audit = AuditListSchema.parse(await (await call(admin, '/api/audit')).json());
    expect(audit.entries.find((e) => e.action === 'grant_key' && e.subject === 'new@example.org:testimony' && e.actor === 'holder@example.org')).toBeDefined();
  });

  it('never lets a member without the role create authority by saving a grant for themselves', async () => {
    const { as, send, enroll, grant, roles } = await staffSetup();
    await enroll('holder@example.org');
    as('holder@example.org');
    expect(await grant('holder@example.org', 'testimony')).toBe(200);
    expect(await grant('holder@example.org', 'identity')).toBe(200);
    await enroll('berta@example.org');
    as('holder@example.org');
    expect(await grant('berta@example.org', 'testimony')).toBe(200);

    await enroll('intruder@example.org');
    expect(await grant('intruder@example.org', 'testimony')).toBe(403);
    expect(await grant('intruder@example.org', 'identity')).toBe(403);
    // Still no authority over anyone else's access.
    expect(await grant('berta@example.org', 'testimony')).toBe(403);
    expect((await send('DELETE', '/api/staff/berta%40example.org/grants/testimony')).status).toBe(403);
    expect((await send('DELETE', '/api/staff/berta%40example.org')).status).toBe(403);
    expect((await send('DELETE', '/api/staff/holder%40example.org')).status).toBe(403);
    expect(await roles()).toEqual({
      'berta@example.org': ['testimony'],
      'holder@example.org': ['identity', 'testimony'],
      'intruder@example.org': [],
    });
  });

  it('drops a member’s grants, and with them their authority, when they enroll a new passkey', async () => {
    const { as, call, admin, enroll, grant, kids } = await staffSetup();
    await enroll('holder@example.org');
    await enroll('berta@example.org');
    as('holder@example.org');
    expect(await grant('berta@example.org', 'testimony')).toBe(200);
    await enroll('berta@example.org');
    const me = StaffMeSchema.parse(await (await call(admin, '/api/staff/me')).json());
    expect(me.enrollment?.kid).toBe(kids['berta@example.org']);
    expect(me.grants).toEqual([]);
    expect(await grant('berta@example.org', 'testimony')).toBe(403);
  });

  it('limits revoking and removing to members who hold every role at stake, and protects key admins', async () => {
    const { as, send, enroll, grant, roles } = await staffSetup();
    await enroll('holder@example.org');
    await enroll('berta@example.org');
    await enroll('ana@example.org');
    as('holder@example.org');
    expect(await grant('berta@example.org', 'testimony')).toBe(200);
    expect(await grant('ana@example.org', 'testimony')).toBe(200);
    expect(await grant('ana@example.org', 'identity')).toBe(200);

    as('berta@example.org');
    // Casos only: cannot take Identidades from Ana or remove her, nor touch the key admin.
    expect((await send('DELETE', '/api/staff/ana%40example.org/grants/identity')).status).toBe(403);
    expect((await send('DELETE', '/api/staff/ana%40example.org')).status).toBe(403);
    expect((await send('DELETE', '/api/staff/holder%40example.org/grants/testimony')).status).toBe(403);
    expect((await send('DELETE', '/api/staff/holder%40example.org')).status).toBe(403);
    expect((await send('DELETE', '/api/staff/ana%40example.org/grants/testimony')).status).toBe(200);

    as('ana@example.org');
    expect((await send('DELETE', '/api/staff/berta%40example.org')).status).toBe(403);
    // Anyone may drop their own access.
    expect((await send('DELETE', '/api/staff/ana%40example.org')).status).toBe(200);
    as('holder@example.org');
    expect((await send('DELETE', '/api/staff/berta%40example.org')).status).toBe(200);
    expect(await roles()).toEqual({ 'holder@example.org': [] });
  });

  it('does not let a role holder overwrite a key admin’s saved grant', async () => {
    const { as, call, admin, enroll, grant } = await staffSetup();
    await enroll('holder@example.org');
    expect(await grant('holder@example.org', 'testimony')).toBe(200);
    const saved = StaffMeSchema.parse(await (await call(admin, '/api/staff/me')).json()).grants;
    await enroll('berta@example.org');
    as('holder@example.org');
    expect(await grant('berta@example.org', 'testimony')).toBe(200);

    as('berta@example.org');
    expect(await grant('holder@example.org', 'testimony')).toBe(403);
    as('holder@example.org');
    expect(StaffMeSchema.parse(await (await call(admin, '/api/staff/me')).json()).grants).toEqual(saved);
  });

  it('rejects an enrollment whose key id is not derived from its public key, or that carries anything else', async () => {
    const { as, send } = await staffSetup();
    as('holder@example.org');
    const e = await enrollment();
    expect((await send('PUT', '/api/staff/me', { ...e, kid: 'member-0000000000000001' })).status).toBe(400);
    expect((await send('PUT', '/api/staff/me', { ...e, privateJwk: { d: 'secret' } })).status).toBe(400);
  });
});
