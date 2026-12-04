/**
 * Case codes and confirmation numbers. A confirmation number carries 80 random bits from the device's CSPRNG, so
 * a plain SHA-256 is enough to keep it out of a leaked database (no slow hash needed), and the hash doubles as the
 * lookup key. Wrong numbers are rate limited (see public.ts).
 */
import { sha256Hex } from '@legalpuente/schema';

const CROCKFORD = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';

export function newCaseCode(): string {
  const chars = Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) => CROCKFORD[b & 31]).join('');
  return `LP-${chars.slice(0, 4)}-${chars.slice(4)}`;
}

export const CASE_CODE = /^LP-[0-9A-HJKMNP-TV-Z]{4}-[0-9A-HJKMNP-TV-Z]{4}$/;

/** `number` is already in canonical form (CONFIRMATION_NUMBER). */
export function confirmationHash(number: string): Promise<string> {
  return sha256Hex(new TextEncoder().encode(`legalpuente-confirmation:${number}`));
}
