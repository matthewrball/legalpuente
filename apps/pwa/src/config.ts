import { OrgPublicKeySchema, type OrgPublicKey } from '@legalpuente/schema';
import bundledKey from './org-key.json';

/** Base URL of the ingestion API. Unset = demo mode: nothing leaves the phone. */
export const API_URL: string | null = import.meta.env.VITE_API_URL?.replace(/\/+$/, '') || null;

/**
 * Organization public key, pinned at build time so a compromised server cannot swap it.
 * Override per deployment with VITE_ORG_PUBLIC_KEY (the JSON printed by `pnpm keys:generate`).
 */
export const ORG_KEY: OrgPublicKey = OrgPublicKeySchema.parse(
  import.meta.env.VITE_ORG_PUBLIC_KEY ? JSON.parse(import.meta.env.VITE_ORG_PUBLIC_KEY) : bundledKey,
);

/** Where the quick-exit button sends the person. `replace` keeps LegalPuente out of the back stack. */
export const QUICK_EXIT_URL = 'https://www.google.com/search?q=clima+hoy';

export const MAX_EVIDENCE_BYTES = 100 * 1024 * 1024;
