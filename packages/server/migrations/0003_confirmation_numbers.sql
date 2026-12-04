-- Confirmation numbers replace the status phrase, and the in-app status check is gone.
-- A person adds information to a case they sent with the case's confirmation number; each addition is a case row
-- of its own, sealed like any other, linked to the original by `appends_to`.

-- SHA-256 of the confirmation number; NULL for additions (they use the original's) and for cases sent before this.
ALTER TABLE cases ADD COLUMN confirmation_hash TEXT;
CREATE UNIQUE INDEX cases_confirmation ON cases (confirmation_hash);

-- Case code of the original case, for an addition; NULL for an original.
ALTER TABLE cases ADD COLUMN appends_to TEXT REFERENCES cases (case_code);
CREATE INDEX cases_appends_to ON cases (appends_to);

-- Nothing reads the status phrase or push endpoints any more; drop them rather than keep them around.
ALTER TABLE cases DROP COLUMN secret_hash;
ALTER TABLE cases DROP COLUMN push;
DROP TABLE status_failures;

-- Wrong confirmation numbers, for the global rate limit on additions. No IP addresses or numbers are stored.
CREATE TABLE confirmation_failures (
  at TEXT NOT NULL
);
CREATE INDEX confirmation_failures_at ON confirmation_failures (at);
