import { describe, expect, it } from 'vitest';
import { fromBase64Url, openBytes, openJson, sealBytes, sealJson, toBase64Url, type OrgPublicKey } from '../src';

async function orgKeys(kid = 'test-2026-12') {
  const pair = (await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits'])) as CryptoKeyPair;
  const pub = await crypto.subtle.exportKey('jwk', pair.publicKey);
  const priv = await crypto.subtle.exportKey('jwk', pair.privateKey);
  const recipient: OrgPublicKey = { kid, jwk: { kty: 'EC', crv: 'P-256', x: pub.x!, y: pub.y! } };
  return { recipient, priv };
}

describe('sealed boxes', () => {
  it('round-trips JSON to the private key holder only', async () => {
    const { recipient, priv } = await orgKeys();
    const payload = { answers: { 'identity.full_name': { kind: 'text', text: 'Persona Ficticia' } }, contact: {} };
    const box = await sealJson(recipient, payload);
    expect(box.ct).not.toContain('Ficticia');
    expect(await openJson(priv, box)).toEqual(payload);

    const other = await orgKeys();
    await expect(openJson(other.priv, box)).rejects.toThrow();
  });

  it('rejects a tampered ciphertext or a swapped key id', async () => {
    const { recipient, priv } = await orgKeys();
    const { header, ciphertext } = await sealBytes(recipient, new TextEncoder().encode('evidence bytes'));
    const tampered = ciphertext.slice();
    tampered[0] = tampered[0]! ^ 1;
    await expect(openBytes(priv, header, tampered)).rejects.toThrow();
    await expect(openBytes(priv, { ...header, kid: 'other' }, ciphertext)).rejects.toThrow();
    expect(new TextDecoder().decode(await openBytes(priv, header, ciphertext))).toBe('evidence bytes');
  });

  it('encodes base64url without padding and decodes it back', () => {
    const bytes = Uint8Array.from({ length: 70_000 }, (_, i) => (i * 131 + 7) % 256);
    const text = toBase64Url(bytes);
    expect(text).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(fromBase64Url(text)).toEqual(bytes);
  });
});
