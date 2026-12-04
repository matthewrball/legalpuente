/**
 * Sealed boxes: data encrypted on the device so that only the holder of the organization's private key can
 * read it. WebCrypto only (browsers, Node ≥ 22, Bun, Deno, Workers). Scheme in docs/security.md.
 */
import { SEALED_ALG, type OrgPublicKey, type SealedBox, type SealedHeader } from './contract';

const HKDF_INFO = new TextEncoder().encode('legalpuente/sealed-box/v1');
const EC = { name: 'ECDH', namedCurve: 'P-256' } as const;

export function toBase64Url(bytes: Uint8Array): string {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) {
    s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function fromBase64Url(text: string): Uint8Array<ArrayBuffer> {
  const bin = atob(text.replace(/-/g, '+').replace(/_/g, '/'));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export async function sha256Hex(data: BufferSource): Promise<string> {
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', data));
  let hex = '';
  for (const b of digest) hex += b.toString(16).padStart(2, '0');
  return hex;
}

/**
 * A staff member's key id, derived from their public key so anyone holding the key can recompute it: the server
 * cannot pair a member's id with a different key without the mismatch showing.
 */
export async function memberKeyId(publicJwk: { x: string; y: string }): Promise<string> {
  return `member-${(await sha256Hex(new TextEncoder().encode(`${publicJwk.x}.${publicJwk.y}`))).slice(0, 16)}`;
}

async function deriveAesKey(privateKey: CryptoKey, publicKey: CryptoKey, usage: KeyUsage): Promise<CryptoKey> {
  const shared = await crypto.subtle.deriveBits({ name: 'ECDH', public: publicKey }, privateKey, 256);
  const ikm = await crypto.subtle.importKey('raw', shared, 'HKDF', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(0), info: HKDF_INFO },
    ikm,
    { name: 'AES-GCM', length: 256 },
    false,
    [usage],
  );
}

/** Encrypt bytes to the organization key. Returns the header and raw ciphertext (GCM tag appended). */
export async function sealBytes(
  recipient: OrgPublicKey,
  plaintext: BufferSource,
): Promise<{ header: SealedHeader; ciphertext: Uint8Array<ArrayBuffer> }> {
  const recipientKey = await crypto.subtle.importKey('jwk', { ...recipient.jwk, ext: true }, EC, false, []);
  const ephemeral = (await crypto.subtle.generateKey(EC, true, ['deriveBits'])) as CryptoKeyPair;
  const aes = await deriveAesKey(ephemeral.privateKey, recipientKey, 'encrypt');
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ciphertext = new Uint8Array(
    await crypto.subtle.encrypt(
      { name: 'AES-GCM', iv, additionalData: new TextEncoder().encode(recipient.kid) },
      aes,
      plaintext,
    ),
  );
  const epk = await crypto.subtle.exportKey('jwk', ephemeral.publicKey);
  return {
    header: {
      alg: SEALED_ALG,
      kid: recipient.kid,
      epk: { kty: 'EC', crv: 'P-256', x: epk.x!, y: epk.y! },
      iv: toBase64Url(iv),
    },
    ciphertext,
  };
}

export async function sealJson(recipient: OrgPublicKey, value: unknown): Promise<SealedBox> {
  const { header, ciphertext } = await sealBytes(recipient, new TextEncoder().encode(JSON.stringify(value)));
  return { ...header, ct: toBase64Url(ciphertext) };
}

/** Decrypt with the organization's private key (admin/backend side). */
export async function openBytes(
  privateJwk: JsonWebKey,
  header: SealedHeader,
  ciphertext: BufferSource,
): Promise<Uint8Array<ArrayBuffer>> {
  const privateKey = await crypto.subtle.importKey('jwk', privateJwk, EC, false, ['deriveBits']);
  const epk = await crypto.subtle.importKey('jwk', { ...header.epk, ext: true }, EC, false, []);
  const aes = await deriveAesKey(privateKey, epk, 'decrypt');
  return new Uint8Array(
    await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: fromBase64Url(header.iv), additionalData: new TextEncoder().encode(header.kid) },
      aes,
      ciphertext,
    ),
  );
}

export async function openJson<T = unknown>(privateJwk: JsonWebKey, box: SealedBox): Promise<T> {
  const { ct, ...header } = box;
  const bytes = await openBytes(privateJwk, header, fromBase64Url(ct));
  return JSON.parse(new TextDecoder().decode(bytes)) as T;
}
