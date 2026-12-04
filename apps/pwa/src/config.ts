import { OrgKeysSchema, type OrgKeys } from '@legalpuente/schema';
import bundledKeys from './org-keys.json';

/**
 * Base URL of the ingestion API, without a trailing slash. Default: this site's own origin (Pages Functions in
 * functions/v1); in development vite proxies /v1 to a local `wrangler pages dev`.
 */
export const API_URL: string = (import.meta.env.VITE_API_URL ?? '/').replace(/\/+$/, '');

/**
 * Organization public keys (testimony + identity), pinned at build time so a compromised server cannot swap
 * them. Override per deployment with VITE_ORG_KEYS (the JSON written by `pnpm keys:generate`).
 */
export const ORG_KEYS: OrgKeys = OrgKeysSchema.parse(
  import.meta.env.VITE_ORG_KEYS ? JSON.parse(import.meta.env.VITE_ORG_KEYS) : bundledKeys,
);

/** Where the quick-exit button sends the person. `replace` keeps LegalPuente out of the back stack. */
export const QUICK_EXIT_URL = 'https://www.google.com/search?q=clima+hoy';

export const MAX_EVIDENCE_BYTES = 100 * 1024 * 1024;
