export const LOCALES = ['es', 'en'] as const;
export type Locale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE: Locale = 'es';

/** Text in every supported locale. Spanish is the source language of all instruments. */
export type Localized = Readonly<Record<Locale, string>>;

export function tr(text: Localized, locale: Locale): string {
  return text[locale] || text[DEFAULT_LOCALE];
}
