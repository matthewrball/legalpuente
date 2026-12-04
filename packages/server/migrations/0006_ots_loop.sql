-- OTS loop hardening: the upgrade loop selects pending batches only, each writer claims its batch, and real
-- failures back off. 'attested' is terminal for the loop (the stored proof has its attestation claim; the loop
-- re-polling it forever would only grow failure rows). Nothing here is 'verified'.

-- One upgrade attempt per backoff step: real errors (timeouts, bad responses) double from one hour up to a
-- day; a clean or waiting attempt keeps the hourly rhythm. Waiting (a calendar 404) is a row, not a failure.
ALTER TABLE ots_batches ADD COLUMN next_try_at TEXT;
ALTER TABLE ots_batches ADD COLUMN backoff_ms INTEGER;

-- Per-batch claim (R2's second-writer guard): the only door into an upgrade. Zero changed rows means another
-- writer (cron run or staff request) owns the batch; a crashed writer's claim is stale and self-expires.
ALTER TABLE ots_batches ADD COLUMN claimed_until TEXT;

CREATE INDEX ots_batches_cron ON ots_batches (state, next_try_at);

-- One row per cron invocation: the machine's record, since it has no actor and writes no audit rows. A dead or
-- misconfigured Worker becomes a visible stopped or 'reason' heartbeat instead of silence. Pruned by age.
CREATE TABLE ots_runs (
  at TEXT NOT NULL,
  upgraded INTEGER NOT NULL,
  failed INTEGER NOT NULL,
  busy INTEGER NOT NULL,               -- claimed by another writer and skipped
  stuck_registered INTEGER NOT NULL,   -- registered but never accepted anywhere; only staff can resume those
  reason TEXT                          -- e.g. ots_unavailable when the calendars are not configured
);
CREATE INDEX ots_runs_at ON ots_runs (at);
