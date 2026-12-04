/**
 * In-memory stand-ins for D1 and R2, backed by node:sqlite, so the API runs end to end in Vitest without
 * Cloudflare. Only the surface the API uses is implemented.
 */
import { readFileSync } from 'node:fs';
import { DatabaseSync, type SQLInputValue } from 'node:sqlite';
import type { Env } from '../src/env';

const MIGRATIONS = [
  '0001_init.sql',
  '0002_staff_passkeys.sql',
  '0003_confirmation_numbers.sql',
  '0004_drop_staff_messages.sql',
  '0005_ots_batches.sql',
  '0006_ots_loop.sql',
  '0007_case_manifests.sql',
  '0008_batch_records.sql',
].map((f) => readFileSync(new URL(`../migrations/${f}`, import.meta.url).pathname, 'utf8'));

export function fakeEnv(overrides: Partial<Env> = {}) {
  const sqlite = new DatabaseSync(':memory:');
  sqlite.exec('PRAGMA foreign_keys = ON');
  for (const sql of MIGRATIONS) sqlite.exec(sql);

  const statement = (query: string, params: SQLInputValue[] = []) => ({
    bind: (...next: SQLInputValue[]) => statement(query, next),
    first: async () => {
      const row = sqlite.prepare(query).get(...params);
      return row ? { ...row } : null;
    },
    all: async () => ({ results: sqlite.prepare(query).all(...params).map((r) => ({ ...r })), success: true }),
    run: async () => ({ success: true, meta: { changes: Number(sqlite.prepare(query).run(...params).changes) } }),
    execute: () =>
      /^\s*SELECT/i.test(query)
        ? { results: sqlite.prepare(query).all(...params).map((r) => ({ ...r })), success: true }
        : { results: [], success: true, meta: { changes: Number(sqlite.prepare(query).run(...params).changes) } },
  });

  const db = {
    prepare: (query: string) => statement(query),
    batch: async (statements: ReturnType<typeof statement>[]) => {
      sqlite.exec('BEGIN');
      try {
        const out = statements.map((s) => s.execute());
        sqlite.exec('COMMIT');
        return out;
      } catch (error) {
        sqlite.exec('ROLLBACK');
        throw error;
      }
    },
  };

  const objects = new Map<string, Uint8Array<ArrayBuffer>>();
  const bucket = {
    put: async (key: string, value: ArrayBuffer) => void objects.set(key, new Uint8Array(value)),
    get: async (key: string) => {
      const bytes = objects.get(key);
      return bytes ? { body: new Blob([bytes]).stream() } : null;
    },
  };

  const env = { DB: db, EVIDENCE: bucket, ...overrides } as unknown as Env;
  return { env, sqlite, objects };
}
