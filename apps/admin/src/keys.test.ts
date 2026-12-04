import { toBase64Url, type PrivateKeyFile } from '@legalpuente/schema';
import { describe, expect, it } from 'vitest';
import { isRecoveryKit, KeyFileError, openRecoveryKit } from './keys';

/** Builds a kit exactly as scripts/make-recovery-kit.mjs does. */
async function makeKit(keys: PrivateKeyFile[], passphrase: string): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const material = await crypto.subtle.importKey('raw', new TextEncoder().encode(passphrase), 'PBKDF2', false, ['deriveKey']);
  const aes = await crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: 100_000 }, material, { name: 'AES-GCM', length: 256 }, false, ['encrypt']);
  const ct = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv, additionalData: new TextEncoder().encode('legalpuente-recovery-kit/v1') },
    aes,
    new TextEncoder().encode(JSON.stringify({ keys })),
  );
  return JSON.stringify({
    format: 'legalpuente-recovery-kit',
    v: 1,
    kdf: { name: 'PBKDF2-SHA256', iterations: 100_000, salt: toBase64Url(salt) },
    iv: toBase64Url(iv),
    ct: toBase64Url(new Uint8Array(ct)),
  });
}

async function orgKey(role: PrivateKeyFile['role']): Promise<PrivateKeyFile> {
  const pair = (await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits'])) as CryptoKeyPair;
  const jwk = await crypto.subtle.exportKey('jwk', pair.privateKey);
  return { kid: `lp-${role}-test`, role, jwk: { kty: 'EC', crv: 'P-256', x: jwk.x!, y: jwk.y!, d: jwk.d! } };
}

describe('recovery kit', () => {
  it('opens with its passphrase and refuses any other', async () => {
    const keys = [await orgKey('testimony'), await orgKey('identity')];
    const kit = await makeKit(keys, 'ABCDE-FGHJK-MNPQR');
    expect(isRecoveryKit(kit)).toBe(true);
    expect(isRecoveryKit(JSON.stringify(keys[0]))).toBe(false);
    expect(await openRecoveryKit(kit, ' ABCDE-FGHJK-MNPQR ')).toEqual(keys);
    await expect(openRecoveryKit(kit, 'ABCDE-FGHJK-MNPQX')).rejects.toEqual(new KeyFileError('wrong_passphrase'));
  });
});
