import { OrgKeysSchema, type OrgKeys } from '@legalpuente/schema';
import bundledKeys from './org-keys.json';

/** Base URL of the ingestion API. Unset = demo mode: nothing leaves the phone. */
export const API_URL: string | null = import.meta.env.VITE_API_URL?.replace(/\/+$/, '') || null;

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
