-- The signed daily batch record (A3). The close (src/close.ts) computes, at the fixed daily cutoff and
-- including an empty batch: the batch record R (a canonical record: protocol version, log id, signing key
-- id, batch number, scheduled UTC slot, leaf count, the RFC 6962 root over the closed leaf set, and the
-- previous batch record's D, null for genesis), the signature s = Ed25519.Sign(sk, context || 0x00 || R)
-- over the exact canonical record bytes, and the stamp digest D = H(R || s) over the raw 64-byte
-- signature. Signing a record is a custody claim over the closed leaf set (a tree root, never anything
-- about a plaintext), and nothing here is 'verified' anywhere. D is what the OTS layer registers — blinded,
-- after the nonce — exactly as a staff-registered digest would be.

-- The digest D finally exists (A3): the daily close's machine (D-C, flipped by decision) registers Ds.
-- Until the OTS_BATCH_SIGNING secret is set on the Worker, each daily close records one ots_runs row with
-- reason 'batch_signing_unavailable' and nothing is closed; with OTS_CALENDARS unset, reason
-- 'ots_unavailable' and nothing is closed: nothing anchors until the team deliberately sets the secrets.

-- One row per closed batch, append-only (R7): nothing ever updates or deletes a row, enforced below — a
-- signed record is frozen at the same instant its leaf set is. batch_number advances by one; slot is the
-- scheduled UTC cutoff (one batch per slot per day); r is the exact canonical record bytes preserved as
-- they were hashed and signed (the proposal's Construction: "preserve the exact canonical bytes used for
-- hashing and signing"); s is the raw 64-byte Ed25519 signature; d = H(r || s).
CREATE TABLE ots_batch_records (
  batch_number INTEGER PRIMARY KEY,   -- advances by one; the genesis record is 1
  slot TEXT NOT NULL UNIQUE,          -- the scheduled UTC cutoff this batch closed (a custodian claim)
  log_id TEXT NOT NULL,
  key_id TEXT NOT NULL,               -- the signing key's kid; rotation is a new key and a new kid
  leaf_count INTEGER NOT NULL,        -- the frozen size of the closed leaf set (0 for an empty batch)
  root TEXT NOT NULL,                 -- the RFC 6962 root over the closed leaves, H(empty) when empty
  previous_d TEXT,                    -- the previous batch record's D; null = genesis
  r TEXT NOT NULL,                    -- the exact canonical record bytes (UTF-8 text), as hashed and signed
  s BLOB NOT NULL,                    -- the raw 64-byte Ed25519 signature over the context || 0x00 || r
  d TEXT NOT NULL UNIQUE,             -- H(r || s), 64 lowercase hex; what the OTS layer registers
  built_at TEXT NOT NULL,
  built_by TEXT NOT NULL              -- the closing machine's identity (never a staff email)
);

-- A closed batch owns its leaves: each case_manifests row records, exactly once at closure (in the close's
-- one transaction, before anything is anchored), which batch it fell into and its index in that batch's
-- frozen leaf order. An anchored manifest is never replaced (0007) and its batch material never changes.
ALTER TABLE case_manifests ADD COLUMN batch_number INTEGER;
ALTER TABLE case_manifests ADD COLUMN leaf_index INTEGER;
-- The close reads its open leaf set (everything not yet in a batch) in registration order.
CREATE INDEX case_manifests_open ON case_manifests (id) WHERE batch_number IS NULL;

-- R7, in the database: a signed record is never mutated or deleted. Tamper-evidence for the leaves would
-- be worth little if the record row itself could be quietly rewritten.
CREATE TRIGGER ots_batch_records_no_update BEFORE UPDATE ON ots_batch_records
BEGIN
  SELECT RAISE(ABORT, 'ots_batch_records is append-only');
END;
CREATE TRIGGER ots_batch_records_no_delete BEFORE DELETE ON ots_batch_records
BEGIN
  SELECT RAISE(ABORT, 'ots_batch_records is append-only');
END;
