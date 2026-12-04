import type { PrivateKeyFile, StaffGrant } from '@legalpuente/schema';
import { describe, expect, it } from 'vitest';
import { assertListed, memberIdentity, openGrants, PasskeyError, relyingPartyId, sealGrant, unwrapMemberKey, wrapMemberKey } from './passkey';

const EC = { name: 'ECDH', namedCurve: 'P-256' } as const;

async function memberPair() {
  const pair = (await crypto.subtle.generateKey(EC, true, ['deriveBits'])) as CryptoKeyPair;
  const pub = await crypto.subtle.exportKey('jwk', pair.publicKey);
  return {
    privateJwk: await crypto.subtle.exportKey('jwk', pair.privateKey),
    publicJwk: { kty: 'EC' as const, crv: 'P-256' as const, x: pub.x!, y: pub.y! },
  };
}

async function orgKey(role: PrivateKeyFile['role']): Promise<PrivateKeyFile> {
  const { privateJwk } = await memberPair();
  return { kid: `lp-${role}-test`, role, jwk: { kty: 'EC', crv: 'P-256', x: privateJwk.x!, y: privateJwk.y!, d: privateJwk.d! } };
}

const prf = (fill: number) => new Uint8Array(32).fill(fill);

describe('member key wrapping', () => {
  it('opens with the same passkey output and email, and refuses any other', async () => {
    const { privateJwk } = await memberPair();
    const wrapped = await wrapMemberKey(prf(7), 'cred-1', 'berta@example.org', privateJwk);
    expect(await unwrapMemberKey(prf(7), 'cred-1', 'berta@example.org', wrapped)).toEqual(privateJwk);
    await expect(unwrapMemberKey(prf(8), 'cred-1', 'berta@example.org', wrapped)).rejects.toBeInstanceOf(PasskeyError);
    // Copying someone's wrapped key to another account does not open it.
    await expect(unwrapMemberKey(prf(7), 'cred-1', 'other@example.org', wrapped)).rejects.toBeInstanceOf(PasskeyError);
  });
});

describe('grants', () => {
  it('opens keys sealed to this member and skips grants it cannot open or whose role does not match', async () => {
    const me = await memberPair();
    const someoneElse = await memberPair();
    const testimony = await orgKey('testimony');
    const identity = await orgKey('identity');
    const at = new Date().toISOString();
    const grants: StaffGrant[] = [
      { role: 'testimony', sealed: await sealGrant({ kid: 'member-0000000000000001', publicJwk: me.publicJwk }, testimony), grantedBy: 'a', grantedAt: at },
      // Sealed to another member's key (e.g. before this member re-enrolled): cannot open, skipped.
      { role: 'identity', sealed: await sealGrant({ kid: 'member-0000000000000002', publicJwk: someoneElse.publicJwk }, identity), grantedBy: 'a', grantedAt: at },
    ];
    expect(await openGrants(me.privateJwk, grants)).toEqual([testimony]);

    const mislabelled: StaffGrant = { ...grants[0]!, role: 'identity' };
    expect(await openGrants(me.privateJwk, [mislabelled])).toEqual([]);
  });
});

describe('relyingPartyId', () => {
  it('shares one passkey between the portal and its preview deployments', () => {
    expect(relyingPartyId('legalpuente-admin.pages.dev')).toBe('legalpuente-admin.pages.dev');
    expect(relyingPartyId('3f2a1b.legalpuente-admin.pages.dev')).toBe('legalpuente-admin.pages.dev');
    expect(relyingPartyId('localhost')).toBe('localhost');
  });
});

describe('verified member identity', () => {
  it('derives the identity from the member key and refuses a listing with substituted coordinates', async () => {
    const me = await memberPair();
    const other = await memberPair();
    const verified = await memberIdentity('berta@example.org', me.privateJwk);
    expect(verified.publicJwk).toEqual(me.publicJwk);
    expect(await memberIdentity('berta@example.org', me.publicJwk)).toEqual(verified);
    expect(() => assertListed(verified, { kid: verified.kid, publicJwk: me.publicJwk })).not.toThrow();

    // Same key id, someone else's key: what a tampered server would list to receive new grants.
    const swapped = { kid: verified.kid, publicJwk: other.publicJwk };
    expect(() => assertListed(verified, swapped)).toThrow(PasskeyError);
    expect(() => assertListed(verified, { ...swapped, publicJwk: { ...me.publicJwk, y: other.publicJwk.y } })).toThrow(PasskeyError);
    // The key id itself must be the one derived from this key.
    const otherKid = (await memberIdentity('x', other.publicJwk)).kid;
    expect(() => assertListed(verified, { kid: otherKid, publicJwk: me.publicJwk })).toThrow(PasskeyError);
  });
});
