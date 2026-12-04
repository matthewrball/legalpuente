import { fromBase64Url, PrivateKeyFileSchema, type OrgPublicKey, type PrivateKeyFile } from '@legalpuente/schema';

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

/**
 * The organization's offline recovery kit (`scripts/make-recovery-kit.mjs`): both private keys in one file,
 * encrypted with AES-256-GCM under a key derived from a passphrase (PBKDF2-SHA256). Only used to restore access
 * when no key holder can unlock with their passkey.
 */
interface RecoveryKit {
  format: 'legalpuente-recovery-kit';
  v: 1;
  kdf: { name: 'PBKDF2-SHA256'; iterations: number; salt: string };
  iv: string;
  ct: string;
}
const RECOVERY_AAD = new TextEncoder().encode('legalpuente-recovery-kit/v1');

function parseKit(text: string): RecoveryKit | null {
  try {
    const kit = JSON.parse(text) as Partial<RecoveryKit> | null;
    const ok =
      kit?.format === 'legalpuente-recovery-kit' &&
      kit.v === 1 &&
      kit.kdf?.name === 'PBKDF2-SHA256' &&
      Number.isInteger(kit.kdf.iterations) &&
      kit.kdf.iterations >= 100_000 &&
      typeof kit.kdf.salt === 'string' &&
      typeof kit.iv === 'string' &&
      typeof kit.ct === 'string';
    return ok ? (kit as RecoveryKit) : null;
  } catch {
    return null;
  }
}

/** True when the file is a recovery kit rather than a single key file. */
export const isRecoveryKit = (text: string): boolean => parseKit(text) !== null;

/** Opens a recovery kit with its passphrase; KeyFileError('wrong_passphrase') when it does not open. */
export async function openRecoveryKit(text: string, passphrase: string): Promise<PrivateKeyFile[]> {
  const kit = parseKit(text);
  if (!kit) throw new KeyFileError('not_a_key_file');
  const material = await crypto.subtle.importKey('raw', new TextEncoder().encode(passphrase.trim()), 'PBKDF2', false, ['deriveKey']);
  const key = await crypto.subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt: fromBase64Url(kit.kdf.salt), iterations: kit.kdf.iterations },
    material,
    { name: 'AES-GCM', length: 256 },
    false,
    ['decrypt'],
  );
  let plain: ArrayBuffer;
  try {
    plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: fromBase64Url(kit.iv), additionalData: RECOVERY_AAD }, key, fromBase64Url(kit.ct));
  } catch {
    throw new KeyFileError('wrong_passphrase');
  }
  let keys: PrivateKeyFile[];
  try {
    const parsed = JSON.parse(new TextDecoder().decode(plain)) as { keys?: unknown };
    keys = (Array.isArray(parsed.keys) ? parsed.keys : []).map((k) => PrivateKeyFileSchema.parse(k));
  } catch {
    throw new KeyFileError('unusable_key');
  }
  for (const k of keys) await crypto.subtle.importKey('jwk', k.jwk, { name: 'ECDH', namedCurve: 'P-256' }, false, ['deriveBits']);
  return keys;
}

/** The public half, used to seal staff work back to the same testimony key. */
export function publicKeyOf(key: PrivateKeyFile): OrgPublicKey {
  return { kid: key.kid, jwk: { kty: 'EC', crv: 'P-256', x: key.jwk.x, y: key.jwk.y } };
}
