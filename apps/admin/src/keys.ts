import { PrivateKeyFileSchema, type OrgPublicKey, type PrivateKeyFile } from '@legalpuente/schema';

/**
 * Private keys for this session. Held in memory only: never written to storage, gone when the tab closes or
 * the staff member locks the portal.
 */
export interface SessionKeys {
  testimony: PrivateKeyFile | null;
  identity: PrivateKeyFile | null;
}

export class KeyFileError extends Error {}

/** Reads a `.private.jwk.json` written by `pnpm keys:generate` and checks it is a usable P-256 private key. */
export async function readKeyFile(file: File): Promise<PrivateKeyFile> {
  let parsed: PrivateKeyFile;
  try {
    parsed = PrivateKeyFileSchema.parse(JSON.parse(await file.text()));
  } catch {
    throw new KeyFileError('not_a_key_file');
  }
  try {
    await crypto.subtle.importKey('jwk', parsed.jwk, { name: 'ECDH', namedCurve: 'P-256' }, false, ['deriveBits']);
  } catch {
    throw new KeyFileError('unusable_key');
  }
  return parsed;
}

/** The public half, used to seal staff work back to the same testimony key. */
export function publicKeyOf(key: PrivateKeyFile): OrgPublicKey {
  return { kid: key.kid, jwk: { kty: 'EC', crv: 'P-256', x: key.jwk.x, y: key.jwk.y } };
}
