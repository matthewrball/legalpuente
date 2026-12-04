/**
 * Passkey unlock. A passkey's PRF extension gives the same 32 secret bytes every time it is used with the same
 * salt, and only that passkey can produce them. We derive an AES key from them to encrypt a member key pair made in
 * the browser; organization keys are then sealed to the member's public key by someone who holds them. Signing in
 * (Cloudflare Access) plus one Touch ID / Face ID prompt unlocks the cases; the server never holds anything that
 * opens them.
 */
import {
  fromBase64Url,
  openJson,
  PrivateKeyFileSchema,
  sealJson,
  toBase64Url,
  type PrivateKeyFile,
  type SealedBox,
  type StaffEnrollment,
  type StaffGrant,
} from '@legalpuente/schema';

const EC = { name: 'ECDH', namedCurve: 'P-256' } as const;
const encoder = new TextEncoder();

export class PasskeyError extends Error {
  constructor(
    readonly code: 'unsupported' | 'no_prf' | 'cancelled' | 'wrong_passkey' | 'failed',
    cause?: unknown,
  ) {
    super(code, { cause });
  }
}

/** The relying party is the portal's own hostname; preview deployments share the production one. */
export function relyingPartyId(hostname = location.hostname): string {
  const production = 'legalpuente-admin.pages.dev';
  return hostname === production || hostname.endsWith(`.${production}`) ? production : hostname;
}

/** Whether this browser can create passkeys with the PRF extension; `unknown` when it cannot tell in advance. */
export async function passkeySupport(): Promise<'ok' | 'unsupported' | 'unknown'> {
  if (!window.PublicKeyCredential || !navigator.credentials?.create) return 'unsupported';
  if (!('getClientCapabilities' in PublicKeyCredential)) return 'unknown';
  const caps = await PublicKeyCredential.getClientCapabilities().catch(() => null);
  if (!caps) return 'unknown';
  return caps['extension:prf'] === false ? 'unsupported' : 'ok';
}

async function wrappingKey(prf: BufferSource, credentialId: string, usage: KeyUsage): Promise<CryptoKey> {
  const material = await crypto.subtle.importKey('raw', prf, 'HKDF', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'HKDF', hash: 'SHA-256', salt: encoder.encode('legalpuente/member-key/v1'), info: encoder.encode(credentialId) },
    material,
    { name: 'AES-GCM', length: 256 },
    false,
    [usage],
  );
}

/** Encrypts the member private key under the PRF output. The email is bound as associated data. */
export async function wrapMemberKey(prf: BufferSource, credentialId: string, email: string, privateJwk: JsonWebKey) {
  const key = await wrappingKey(prf, credentialId, 'encrypt');
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv, additionalData: encoder.encode(email) },
    key,
    encoder.encode(JSON.stringify(privateJwk)),
  );
  return { iv: toBase64Url(iv), ct: toBase64Url(new Uint8Array(ct)) };
}

export async function unwrapMemberKey(
  prf: BufferSource,
  credentialId: string,
  email: string,
  wrapped: StaffEnrollment['wrappedKey'],
): Promise<JsonWebKey> {
  const key = await wrappingKey(prf, credentialId, 'decrypt');
  try {
    const plain = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: fromBase64Url(wrapped.iv), additionalData: encoder.encode(email) },
      key,
      fromBase64Url(wrapped.ct),
    );
    return JSON.parse(new TextDecoder().decode(plain)) as JsonWebKey;
  } catch (error) {
    throw new PasskeyError('wrong_passkey', error);
  }
}

/** Seals an organization key to a member, so only that member's passkey can open it. */
export function sealGrant(member: Pick<StaffEnrollment, 'kid' | 'publicJwk'>, key: PrivateKeyFile): Promise<SealedBox> {
  return sealJson({ kid: member.kid, jwk: member.publicJwk }, key);
}

/** Opens the member's grants; a grant that does not open (sealed to an older key) is skipped. */
export async function openGrants(memberPrivateJwk: JsonWebKey, grants: readonly StaffGrant[]): Promise<PrivateKeyFile[]> {
  const keys: PrivateKeyFile[] = [];
  for (const grant of grants) {
    try {
      const key = PrivateKeyFileSchema.parse(await openJson(memberPrivateJwk, grant.sealed));
      if (key.role === grant.role) keys.push(key);
    } catch {
      // Not sealed to this member key; the holder needs to grant again.
    }
  }
  return keys;
}

function prfOutput(credential: PublicKeyCredential): BufferSource | null {
  return credential.getClientExtensionResults().prf?.results?.first ?? null;
}

function asPasskeyError(error: unknown): PasskeyError {
  if (error instanceof PasskeyError) return error;
  if (error instanceof DOMException && (error.name === 'NotAllowedError' || error.name === 'AbortError')) {
    return new PasskeyError('cancelled', error);
  }
  return new PasskeyError('failed', error);
}

async function evaluate(credentialId: string, prfSalt: string): Promise<BufferSource> {
  let credential: PublicKeyCredential | null;
  try {
    credential = (await navigator.credentials.get({
      publicKey: {
        rpId: relyingPartyId(),
        challenge: crypto.getRandomValues(new Uint8Array(32)),
        allowCredentials: [{ type: 'public-key', id: fromBase64Url(credentialId) }],
        userVerification: 'required',
        extensions: { prf: { eval: { first: fromBase64Url(prfSalt) } } },
      },
    })) as PublicKeyCredential | null;
  } catch (error) {
    throw asPasskeyError(error);
  }
  const output = credential && prfOutput(credential);
  if (!output) throw new PasskeyError('no_prf');
  return output;
}

/**
 * Creates the member's passkey and member key pair. Returns what the server stores; the private key leaves this
 * function only encrypted. Throws PasskeyError ('no_prf' when the passkey provider cannot derive keys).
 */
export async function enrollPasskey(email: string): Promise<StaffEnrollment> {
  const prfSalt = toBase64Url(crypto.getRandomValues(new Uint8Array(32)));
  let created: PublicKeyCredential | null;
  try {
    created = (await navigator.credentials.create({
      publicKey: {
        rp: { id: relyingPartyId(), name: 'LegalPuente' },
        user: { id: crypto.getRandomValues(new Uint8Array(16)), name: email, displayName: email },
        challenge: crypto.getRandomValues(new Uint8Array(32)),
        pubKeyCredParams: [
          { type: 'public-key', alg: -7 },
          { type: 'public-key', alg: -257 },
        ],
        authenticatorSelection: { residentKey: 'required', userVerification: 'required' },
        extensions: { prf: { eval: { first: fromBase64Url(prfSalt) } } },
      },
    })) as PublicKeyCredential | null;
  } catch (error) {
    throw asPasskeyError(error);
  }
  if (!created) throw new PasskeyError('failed');
  const credentialId = toBase64Url(new Uint8Array(created.rawId));
  if (created.getClientExtensionResults().prf?.enabled === false) throw new PasskeyError('no_prf');
  // Some providers only evaluate the PRF on sign-in, not at creation: ask once more if needed.
  const prf = prfOutput(created) ?? (await evaluate(credentialId, prfSalt));

  const pair = (await crypto.subtle.generateKey(EC, true, ['deriveBits'])) as CryptoKeyPair;
  const publicJwk = await crypto.subtle.exportKey('jwk', pair.publicKey);
  const privateJwk = await crypto.subtle.exportKey('jwk', pair.privateKey);
  const kid = `member-${Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) => b.toString(16).padStart(2, '0')).join('')}`;
  return {
    credentialId,
    prfSalt,
    kid,
    publicJwk: { kty: 'EC', crv: 'P-256', x: publicJwk.x!, y: publicJwk.y! },
    wrappedKey: await wrapMemberKey(prf, credentialId, email, privateJwk),
  };
}

/** One Touch ID / Face ID prompt: returns the organization keys granted to this member. */
export async function unlockWithPasskey(
  email: string,
  enrollment: Pick<StaffEnrollment, 'credentialId' | 'prfSalt' | 'wrappedKey'>,
  grants: readonly StaffGrant[],
): Promise<PrivateKeyFile[]> {
  const prf = await evaluate(enrollment.credentialId, enrollment.prfSalt);
  const memberKey = await unwrapMemberKey(prf, enrollment.credentialId, email, enrollment.wrappedKey);
  return openGrants(memberKey, grants);
}
