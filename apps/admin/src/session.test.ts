import { sealJson, type AdminCase, type CaseStatusValue, type PrivateKeyFile, type SealedBox, type TestimonyPayload } from '@legalpuente/schema';
import { describe, expect, it } from 'vitest';
import { publicKeyOf, readKeyFile } from './keys';
import { CaseSession, SessionLockedError, type CaseSessionApi } from './session';

async function keyFile(role: 'testimony' | 'identity', kid: string): Promise<PrivateKeyFile> {
  const pair = (await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits'])) as CryptoKeyPair;
  const jwk = await crypto.subtle.exportKey('jwk', pair.privateKey);
  return { kid, role, jwk: { kty: 'EC', crv: 'P-256', x: jwk.x!, y: jwk.y!, d: jwk.d! } };
}

const asFile = (key: PrivateKeyFile) => new File([JSON.stringify(key)], `${key.kid}.private.jwk.json`);

const testimony = (marker: string): TestimonyPayload => ({
  instrumentId: 'general',
  instrumentVersion: '2026-12-03',
  categoryId: 'unsure',
  locale: 'es',
  startedAt: '2026-12-01T10:00:00.000Z',
  consent: { internal_use: true },
  answers: { 'general.D.1': { kind: 'text', text: marker } },
  urgent: false,
  contactChannels: ['in_app'],
  evidence: [],
});

async function sealedCase(code: string, key: PrivateKeyFile, marker: string): Promise<AdminCase> {
  return {
    caseCode: code,
    receivedAt: '2026-12-03T10:00:00.000Z',
    status: 'received',
    statusUpdatedAt: '2026-12-03T10:00:00.000Z',
    testimony: await sealJson(publicKeyOf(key), testimony(marker)),
    work: null,
    workUpdatedAt: null,
    workUpdatedBy: null,
    hasIdentity: false,
    evidence: [],
    appendsTo: null,
    additions: [],
  };
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((r) => (resolve = r));
  return { promise, resolve };
}

/**
 * API whose case list resolves only when the test says so. `until` waits for the session to reach a
 * call (no timers): it resumes whenever the API is called and re-checks the condition.
 */
function controlledApi() {
  const listings: { resolve(cases: AdminCase[]): void }[] = [];
  let wake = () => {};
  const called = () => wake();
  const until = async (condition: () => boolean) => {
    while (!condition()) await new Promise<void>((resolve) => (wake = resolve));
  };
  const api: CaseSessionApi = {
    cases: () => {
      const d = deferred<AdminCase[]>();
      listings.push(d);
      called();
      return d.promise;
    },
    saveWork: async (_code: string, _work: SealedBox) => {},
    setStatus: async (_code: string, _status: CaseStatusValue) => {},
    identity: async () => {
      throw new Error('unused');
    },
    evidence: async () => {
      throw new Error('unused');
    },
  };
  return { api, listings, until };
}

const plaintextOf = (session: CaseSession) => JSON.stringify(session.getState());

describe('CaseSession lock', () => {
  it('drops a case list that arrives after Bloquear', async () => {
    const keyA = await keyFile('testimony', 'kid-a');
    const { api, listings, until } = controlledApi();
    const session = new CaseSession(api, () => 'error');

    const loading = session.unlock(async () => [await readKeyFile(asFile(keyA))]);
    await until(() => listings.length === 1);
    session.lock();
    listings[0]!.resolve([await sealedCase('LP-AAAA-AAAA', keyA, 'SECRETO-A')]);
    await loading;

    expect(session.getState().cases).toEqual([]);
    expect(session.getState().keys).toEqual({ testimony: null, identity: null });
    expect(plaintextOf(session)).not.toContain('SECRETO-A');
  });

  it('never shows the previous key’s cases after unlocking with a different key', async () => {
    const keyA = await keyFile('testimony', 'kid-a');
    const keyB = await keyFile('testimony', 'kid-b');
    const { api, listings, until } = controlledApi();
    const session = new CaseSession(api, () => 'error');

    const loadingA = session.unlock(async () => [await readKeyFile(asFile(keyA))]);
    await until(() => listings.length === 1);
    session.lock();
    const loadingB = session.unlock(async () => [await readKeyFile(asFile(keyB))]);
    await until(() => listings.length === 2);
    // Before B's list arrives, the queue is empty: nothing from A is on screen.
    expect(session.getState().cases).toEqual([]);

    listings[1]!.resolve([await sealedCase('LP-BBBB-BBBB', keyB, 'SECRETO-B')]);
    await loadingB;
    // A's request finishes last and must not overwrite B's queue.
    listings[0]!.resolve([await sealedCase('LP-AAAA-AAAA', keyA, 'SECRETO-A')]);
    await loadingA;

    expect(session.getState().cases.map((c) => c.code)).toEqual(['LP-BBBB-BBBB']);
    expect(session.getState().keys.testimony?.kid).toBe('kid-b');
    expect(plaintextOf(session)).not.toContain('SECRETO-A');
  });

  it('refuses a key file that finishes reading after Bloquear', async () => {
    const keyA = await keyFile('testimony', 'kid-a');
    const { api } = controlledApi();
    const session = new CaseSession(api, () => 'error');

    const loading = session.unlock(async () => [await readKeyFile(asFile(keyA))]);
    session.lock();
    await expect(loading).rejects.toBeInstanceOf(SessionLockedError);
    expect(session.getState().keys.testimony).toBeNull();
  });
});
