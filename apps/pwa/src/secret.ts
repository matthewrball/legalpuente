import { CONFIRMATION_NUMBER } from '@legalpuente/schema';

const CROCKFORD = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';

/** 16 Crockford base-32 characters from the CSPRNG (80 bits), in groups of four: `7K2M-9QXD-4HRT-B8WN`. */
export function newConfirmationNumber(): string {
  const chars = Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => CROCKFORD[b & 31]).join('');
  return chars.match(/.{4}/g)!.join('-');
}

/**
 * Canonical form of a typed confirmation number, or null when it cannot be one. Case, spaces and dashes do not
 * matter, and the letters people confuse with digits are read as Crockford does (O → 0, I and L → 1).
 */
export function normalizeConfirmationNumber(text: string): string | null {
  const raw = text
    .toUpperCase()
    .replace(/[\s-]/g, '')
    .replace(/O/g, '0')
    .replace(/[IL]/g, '1');
  if (raw.length !== 16) return null;
  const grouped = raw.match(/.{4}/g)!.join('-');
  return CONFIRMATION_NUMBER.test(grouped) ? grouped : null;
}

/** A case code (LP-XXXX-XXXX) typed where the confirmation number belongs. */
export function looksLikeCaseCode(text: string): boolean {
  return /^\s*LP[\s-]?/i.test(text);
}
