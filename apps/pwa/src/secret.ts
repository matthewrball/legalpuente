import { wordlist as english } from '@scure/bip39/wordlists/english.js';
import { wordlist as spanish } from '@scure/bip39/wordlists/spanish.js';
import type { Locale } from '@legalpuente/schema';

/** 5 words from a 2048-word list ≈ 55 bits. The API must also rate-limit status checks. */
const WORDS = 5;

export function newSecretPhrase(locale: Locale): string[] {
  const list = locale === 'es' ? spanish : english;
  const random = crypto.getRandomValues(new Uint16Array(WORDS));
  return Array.from(random, (n) => list[n & 2047]!);
}

/** Canonical form sent to the API: lowercase, no accents, single spaces. Typing "Ábaco  LAGO" matches "abaco lago". */
export function normalizeSecret(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/[^a-z\s]/g, ' ')
    .trim()
    .replace(/\s+/g, ' ');
}

export function normalizeCaseCode(text: string): string {
  const raw = text.toUpperCase().replace(/[^0-9A-Z]/g, '').replace(/^LP/, '');
  return raw.length === 8 ? `LP-${raw.slice(0, 4)}-${raw.slice(4)}` : text.trim().toUpperCase();
}
