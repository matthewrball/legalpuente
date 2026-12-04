/**
 * Verification code for a member key. A compromised server could swap a member's public key so that a holder seals
 * an organization key to someone else; comparing this code with the member over another channel catches that.
 */
export async function memberCode(kid: string, publicJwk: { x: string; y: string }): Promise<string> {
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${kid}:${publicJwk.x}:${publicJwk.y}`)));
  const hex = Array.from(digest.subarray(0, 8), (b) => b.toString(16).padStart(2, '0'))
    .join('')
    .toUpperCase();
  return hex.match(/.{4}/g)!.join('-');
}
