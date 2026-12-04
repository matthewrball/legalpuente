/**
 * On-device storage for an unfinished testimony. Everything at rest is AES-GCM encrypted with a key derived
 * from the person's PIN (PBKDF2-SHA256). A PIN deters someone browsing the phone; it does not stop a forensic
 * attacker with time (see docs/security.md). Ten wrong PINs erase the draft.
 */
import { clear, createStore, del, get, set } from 'idb-keyval';
import { MissingEvidenceError } from './evidence';

const store = createStore('legalpuente', 'vault');
const ITERATIONS = 310_000;
export const MAX_PIN_ATTEMPTS = 10;
const CHECK = new TextEncoder().encode('legalpuente-vault-v1');

interface VaultMeta {
  salt: Uint8Array<ArrayBuffer>;
  iterations: number;
  check: Sealed;
  failedAttempts: number;
}

interface Sealed {
  iv: Uint8Array<ArrayBuffer>;
  data: ArrayBuffer;
}

export class WrongPinError extends Error {
  constructor(readonly attemptsLeft: number) {
    super('wrong PIN');
  }
}

async function deriveKey(pin: string, salt: Uint8Array<ArrayBuffer>, iterations: number): Promise<CryptoKey> {
  const material = await crypto.subtle.importKey('raw', new TextEncoder().encode(pin), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt, iterations },
    material,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

async function encrypt(key: CryptoKey, bytes: BufferSource): Promise<Sealed> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  return { iv, data: await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, bytes) };
}

async function decrypt(key: CryptoKey, sealed: Sealed): Promise<ArrayBuffer> {
  return crypto.subtle.decrypt({ name: 'AES-GCM', iv: sealed.iv }, key, sealed.data);
}

export async function hasVault(): Promise<boolean> {
  return (await get('meta', store)) !== undefined;
}

export async function createVault(pin: string): Promise<CryptoKey> {
  await clear(store);
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const key = await deriveKey(pin, salt, ITERATIONS);
  const meta: VaultMeta = { salt, iterations: ITERATIONS, check: await encrypt(key, CHECK), failedAttempts: 0 };
  await set('meta', meta, store);
  return key;
}

export async function unlockVault(pin: string): Promise<CryptoKey> {
  const meta = await get<VaultMeta>('meta', store);
  if (!meta) throw new Error('no vault');
  const key = await deriveKey(pin, meta.salt, meta.iterations);
  try {
    await decrypt(key, meta.check);
  } catch {
    const failedAttempts = meta.failedAttempts + 1;
    if (failedAttempts >= MAX_PIN_ATTEMPTS) {
      await wipeVault();
      throw new WrongPinError(0);
    }
    await set('meta', { ...meta, failedAttempts }, store);
    throw new WrongPinError(MAX_PIN_ATTEMPTS - failedAttempts);
  }
  if (meta.failedAttempts > 0) await set('meta', { ...meta, failedAttempts: 0 }, store);
  return key;
}

export async function saveJson(key: CryptoKey, name: string, value: unknown): Promise<void> {
  await set(`json:${name}`, await encrypt(key, new TextEncoder().encode(JSON.stringify(value))), store);
}

export async function loadJson<T>(key: CryptoKey, name: string): Promise<T | undefined> {
  const sealed = await get<Sealed>(`json:${name}`, store);
  if (!sealed) return undefined;
  return JSON.parse(new TextDecoder().decode(await decrypt(key, sealed))) as T;
}

export async function saveBlob(key: CryptoKey, id: string, bytes: Uint8Array<ArrayBuffer>): Promise<void> {
  await set(`blob:${id}`, await encrypt(key, bytes), store);
}

export async function loadBlob(key: CryptoKey, id: string): Promise<Uint8Array<ArrayBuffer>> {
  const sealed = await get<Sealed>(`blob:${id}`, store);
  if (!sealed) throw new MissingEvidenceError(id);
  return new Uint8Array(await decrypt(key, sealed));
}

export async function deleteBlob(id: string): Promise<void> {
  await del(`blob:${id}`, store);
}

/** Erase the draft, evidence and PIN material from this device. */
export async function wipeVault(): Promise<void> {
  await clear(store);
}
