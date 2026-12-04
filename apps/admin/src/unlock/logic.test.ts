import type { AuditEntry, PrivateKeyFile, StaffGrant, StaffMe } from '@legalpuente/schema';
import { describe, expect, it } from 'vitest';
import { AdminApiError } from '../api';
import { KeyFileError, type SessionKeys } from '../keys';
import { memberIdentity, PasskeyError } from '../passkey';
import { SessionLockedError } from '../session';
import { memberCode } from './fingerprint';
import {
  accessEvents,
  actionError,
  fileKeyNotice,
  parseSubject,
  pickKeys,
  roleControls,
  selfCheck,
  selfGrantRecipient,
  sortMembers,
  unlockView,
} from './logic';

const AT = '2026-12-01T10:00:00.000Z';
const ENROLLMENT: NonNullable<StaffMe['enrollment']> = {
  credentialId: 'cred',
  prfSalt: 'salt',
  kid: 'member-0123456789abcdef',
  publicJwk: { kty: 'EC', crv: 'P-256', x: 'xx', y: 'yy' },
  wrappedKey: { iv: 'iv', ct: 'ct' },
  enrolledAt: AT,
};
const grant = (role: StaffGrant['role']): StaffGrant => ({
  role,
  sealed: {} as StaffGrant['sealed'],
  grantedBy: 'ana@example.org',
  grantedAt: AT,
});
const key = (role: PrivateKeyFile['role'], kid = `lp-${role}-1`): PrivateKeyFile => ({
  kid,
  role,
  jwk: { kty: 'EC', crv: 'P-256', x: 'x', y: 'y', d: 'd' },
});
const NO_KEYS: SessionKeys = { testimony: null, identity: null };

describe('unlockView', () => {
  it('asks to set up a passkey before anything else, unless the browser cannot', () => {
    expect(unlockView({ enrollment: null, grants: [] }, 'ok')).toBe('enroll');
    expect(unlockView({ enrollment: null, grants: [] }, 'unknown')).toBe('enroll');
    expect(unlockView({ enrollment: null, grants: [] }, 'unsupported')).toBe('unsupported');
    expect(unlockView({ enrollment: ENROLLMENT, grants: [grant('testimony')] }, 'unsupported')).toBe('unsupported');
  });

  it('unlocks only with a cases grant; an identity grant alone still waits', () => {
    expect(unlockView({ enrollment: ENROLLMENT, grants: [grant('testimony'), grant('identity')] }, 'ok')).toBe('unlock');
    expect(unlockView({ enrollment: ENROLLMENT, grants: [] }, 'ok')).toBe('waiting');
    expect(unlockView({ enrollment: ENROLLMENT, grants: [grant('identity')] }, 'unknown')).toBe('waiting');
  });
});

describe('actionError', () => {
  it('treats a passkey that cannot derive keys like an unsupported browser', () => {
    expect(actionError(new PasskeyError('no_prf'))).toBe('unsupported');
    expect(actionError(new PasskeyError('cancelled'))).toBe('cancelled');
    expect(actionError(new PasskeyError('wrong_passkey'))).toBe('wrong_passkey');
  });

  it('says nothing when the portal was locked meanwhile, and keeps server and file codes', () => {
    expect(actionError(new SessionLockedError())).toBeNull();
    expect(actionError(new AdminApiError(403, 'not_a_holder'))).toBe('not_a_holder');
    expect(actionError(new KeyFileError('unusable_key'))).toBe('unusable_key');
    expect(actionError(new TypeError('Failed to fetch'))).toBe('unreachable');
  });
});

describe('pickKeys', () => {
  it('keeps one key per role, testimony first', () => {
    const picked = pickKeys([key('identity'), key('testimony', 'old'), key('testimony', 'new')]);
    expect(picked.map((k) => `${k.role}:${k.kid}`)).toEqual(['testimony:new', 'identity:lp-identity-1']);
  });
});

describe('fileKeyNotice', () => {
  it('only speaks about file keys still open in this session', () => {
    const loaded = [
      { role: 'testimony' as const, kid: 'lp-testimony-1', saved: true, refused: false },
      { role: 'identity' as const, kid: 'lp-identity-1', saved: false, refused: false },
    ];
    expect(fileKeyNotice(loaded, NO_KEYS)).toEqual({ unsaved: [], saved: [] });
    const open = fileKeyNotice(loaded, { testimony: key('testimony'), identity: key('identity') });
    expect(open.saved.map((f) => f.role)).toEqual(['testimony']);
    expect(open.unsaved.map((f) => f.role)).toEqual(['identity']);
    // Same role, different key (unlocked later with a passkey grant of a rotated key): not the file's key.
    expect(fileKeyNotice(loaded, { testimony: key('testimony', 'lp-testimony-2'), identity: null })).toEqual({ unsaved: [], saved: [] });
  });
});

describe('roleControls', () => {
  const held = { role: 'testimony' as const, grantedBy: 'ana@example.org', grantedAt: AT };

  it('offers to grant only the keys open in this session, and to remove the ones held', () => {
    const controls = roleControls({ roles: [held] }, { testimony: key('testimony'), identity: null });
    expect(controls).toEqual([
      { role: 'testimony', held, canGrant: false },
      { role: 'identity', held: null, canGrant: false },
    ]);
    const pending = roleControls({ roles: [] }, { testimony: key('testimony'), identity: key('identity') });
    expect(pending.map((c) => c.canGrant)).toEqual([true, true]);
    expect(roleControls({ roles: [] }, { testimony: key('testimony'), identity: null }).map((c) => c.canGrant)).toEqual([true, false]);
  });
});

describe('sortMembers', () => {
  it('puts members waiting for access first, then by email', () => {
    const roles = [{ role: 'testimony' as const, grantedBy: 'a', grantedAt: AT }];
    const sorted = sortMembers([
      { email: 'ana@x.org', roles },
      { email: 'zoe@x.org', roles: [] },
      { email: 'berta@x.org', roles: [] },
      { email: 'carla@x.org', roles },
    ]);
    expect(sorted.map((m) => m.email)).toEqual(['berta@x.org', 'zoe@x.org', 'ana@x.org', 'carla@x.org']);
  });
});

describe('accessEvents and parseSubject', () => {
  const entry = (at: string, action: AuditEntry['action'], subject: string | null): AuditEntry => ({
    at,
    actor: 'ana@x.org',
    action,
    caseCode: null,
    subject,
  });

  it('keeps access changes only, newest first, up to the limit', () => {
    const events = accessEvents(
      [
        entry('2026-12-01T09:00:00.000Z', 'grant_key', 'berta@x.org:identity'),
        entry('2026-12-01T11:00:00.000Z', 'list_cases', null),
        entry('2026-12-01T10:00:00.000Z', 'enroll_passkey', 'berta@x.org'),
        entry('2026-12-01T12:00:00.000Z', 'revoke_key', 'carla@x.org:testimony'),
      ],
      2,
    );
    expect(events.map((e) => e.action)).toEqual(['revoke_key', 'enroll_passkey']);
  });

  it('splits the member from the key role', () => {
    expect(parseSubject('berta@x.org:identity')).toEqual({ email: 'berta@x.org', role: 'identity' });
    expect(parseSubject('berta@x.org')).toEqual({ email: 'berta@x.org', role: null });
  });
});

describe('memberCode', () => {
  it('is a stable 4×4 hex code that changes with the public key', async () => {
    const code = await memberCode('member-0123456789abcdef', { x: 'xx', y: 'yy' });
    expect(code).toMatch(/^[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{4}$/);
    expect(await memberCode('member-0123456789abcdef', { x: 'xx', y: 'yy' })).toBe(code);
    expect(await memberCode('member-0123456789abcdef', { x: 'xX', y: 'yy' })).not.toBe(code);
    expect(await memberCode('member-0123456789abcdee', { x: 'xx', y: 'yy' })).not.toBe(code);
  });

  it('is the first 8 bytes of SHA-256 over kid:x:y', async () => {
    // printf 'k:x:y' | shasum -a 256
    expect(await memberCode('k', { x: 'x', y: 'y' })).toBe('DFF2-E27A-EA26-1148');
  });
});

describe('selfGrantRecipient', () => {
  const EC = { name: 'ECDH', namedCurve: 'P-256' } as const;
  const publicJwk = async () => {
    const pair = (await crypto.subtle.generateKey(EC, true, ['deriveBits'])) as CryptoKeyPair;
    return crypto.subtle.exportKey('jwk', pair.publicKey);
  };

  it('seals to the key the passkey opened, never to the server copy', async () => {
    const verified = await memberIdentity('berta@x.org', await publicJwk());
    const listed = { kid: verified.kid, publicJwk: { ...verified.publicJwk } };
    const recipient = selfGrantRecipient(verified, 'berta@x.org', listed);
    expect(recipient).toBe(verified);
    expect(recipient).not.toBe(listed);
  });

  it('refuses when the server lists the same key id with another public key', async () => {
    const verified = await memberIdentity('berta@x.org', await publicJwk());
    const attacker = await publicJwk();
    const substituted = { kid: verified.kid, publicJwk: { ...verified.publicJwk, x: attacker.x!, y: attacker.y! } };
    // PasskeyError's message is its code.
    expect(() => selfGrantRecipient(verified, 'berta@x.org', substituted)).toThrow(new PasskeyError('mismatch'));
    expect(selfCheck(verified, 'berta@x.org', substituted)).toEqual({ state: 'mismatch' });
  });

  it('needs the passkey first when this tab has not verified this member', async () => {
    const verified = await memberIdentity('ana@x.org', await publicJwk());
    const listed = { kid: verified.kid, publicJwk: verified.publicJwk };
    expect(selfGrantRecipient(null, 'berta@x.org', listed)).toBeNull();
    // Verified as someone else (another account in this tab): not this member.
    expect(selfGrantRecipient(verified, 'berta@x.org', listed)).toBeNull();
  });
});
