-- OpenTimestamps batch registry. The digest D arrives as an opaque input: nothing here computes it yet, so
-- nothing can mistake this for cases being timestamped. R2 holds the proof bytes (ots/{batch_id}.ots); the D1
-- state is only a guarded index over inspect(proof) and may lag it, always in the conservative direction.
-- The nonce is committed here BEFORE the first network byte, so every attempt on a batch blinds D the same way.

-- One row per registered digest. digest is UNIQUE: re-registering the same D resumes (no accepted proof yet)
-- or replays (proof exists) instead of submitting a second blinded commitment of the same batch.
CREATE TABLE ots_batches (
  batch_id TEXT PRIMARY KEY,
  digest TEXT NOT NULL UNIQUE,        -- 64 lowercase hex = the 32-byte SHA-256 batch digest D
  state TEXT NOT NULL,                -- registered | pending | attested; never 'verified'
  nonce BLOB NOT NULL,                -- 32 bytes, made at registration; see R3, not a key
  registered_at TEXT NOT NULL,
  registered_by TEXT NOT NULL,
  submitted_at TEXT,                  -- first time >= 1 calendar returned an acceptable proof
  updated_at TEXT NOT NULL            -- last submit/upgrade attempt or state change (cron picks by this)
);
-- The steady-state query: candidates for cron upgrades, oldest pending first.
CREATE INDEX ots_batches_upgrade ON ots_batches (state, updated_at);

-- Every submit/upgrade attempt per calendar that failed or was unacceptable, retained as data: failures and
-- delays are never rewritten into history (R5). Codes only, never calendar response bodies.
CREATE TABLE ots_attempts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  batch_id TEXT NOT NULL REFERENCES ots_batches (batch_id),
  kind TEXT NOT NULL,                 -- submit | upgrade
  at TEXT NOT NULL,
  calendar TEXT NOT NULL,             -- exact base the attempt went to
  code TEXT NOT NULL                  -- OtsError code, e.g. timeout, bad_response
);
CREATE INDEX ots_attempts_batch ON ots_attempts (batch_id, id);
