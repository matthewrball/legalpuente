/**
 * The subset of Cloudflare's D1 and R2 bindings this API uses. Declared here instead of pulling in
 * @cloudflare/workers-types, whose globals clash with the DOM types the shared schema package is written against.
 */
export interface D1PreparedStatement {
  bind(...values: unknown[]): D1PreparedStatement;
  first<T = Record<string, unknown>>(): Promise<T | null>;
  all<T = Record<string, unknown>>(): Promise<{ results: T[] }>;
  run(): Promise<unknown>;
}

export interface D1Database {
  prepare(query: string): D1PreparedStatement;
  /** Runs the statements in one transaction. */
  batch(statements: D1PreparedStatement[]): Promise<{ results: unknown[] }[]>;
}

export interface R2Bucket {
  put(key: string, value: ArrayBuffer): Promise<unknown>;
  get(key: string): Promise<{ body: ReadableStream } | null>;
}

export interface Env {
  DB: D1Database;
  /** Sealed evidence blobs. Absent until R2 is enabled on the account; evidence endpoints answer 503 meanwhile. */
  EVIDENCE?: R2Bucket;
  /** Cloudflare Access team domain, e.g. `legalpuente.cloudflareaccess.com`. Admin API refuses all requests without it. */
  ACCESS_TEAM_DOMAIN?: string;
  /** Application Audience (AUD) tag of the Access application protecting the admin portal. */
  ACCESS_AUD?: string;
  /** Local development only (`.dev.vars`): acts as this staff email for requests to localhost. */
  DEV_ADMIN_EMAIL?: string;
  /**
   * Comma-separated staff emails trusted to save the organization keys to their passkey the first time (from the
   * key files) and to manage who else gets them. Set as a Pages secret, not in the repo. See docs/admin.md.
   */
  KEY_ADMINS?: string;
  /**
   * The daily close's Ed25519 custodian key, as the JSON the `batch-key:generate` script writes:
   * `{"kid": "...", "jwk": <private Ed25519 JWK>}`. Set as a secret on the `legalpuente-ots` Worker, not in
   * the repo. Until it is set, each daily close records one `ots_runs` row with reason
   * `batch_signing_unavailable` and nothing is closed, like the OTS endpoints before `OTS_CALENDARS`.
   */
  OTS_BATCH_SIGNING?: string;
  /**
   * Exact HTTPS calendar bases (comma-separated) the OTS integration may talk to, e.g.
   * `https://a.example,https://b.example`. Until it is set, the OTS endpoints answer 503, like evidence storage.
   */
  OTS_CALENDARS?: string;
}

export const MAX_EVIDENCE_BYTES = 105 * 1024 * 1024;

export const now = () => new Date().toISOString();
