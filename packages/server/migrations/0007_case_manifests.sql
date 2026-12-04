-- Case manifests (A2): what a case's sealed objects were at registration. At intake the server hashes the
-- exact stored bytes of every sealed object -- the R2 evidence objects and the stored text of the sealed
-- testimony/consent/identity columns -- and writes one row per manifest. Every later sealed work save appends
-- a new revision covering the case's full object set including the work column's text of that revision.
-- Revisions are append-only: nothing ever updates or replaces a row, so a later registration can never
-- silently rewrite what an earlier one committed to (corrections are new revisions, never rewrites).

-- A manifest is a registration of stored ciphertext digests: a custody claim, never a truth claim. Nothing
-- here is 'verified' anywhere, and nothing leaves the system -- no digest of any sealed object is submitted
-- anywhere until the batch record and its stamp digest D exist (A3).

CREATE TABLE case_manifests (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  case_code TEXT NOT NULL REFERENCES cases (case_code),
  -- 0 at intake; for cases that predate this table, 0 at their first work save after it (a registration of
  -- the stored bytes at that moment, whenever it happens). Advances by one per sealed work revision.
  revision INTEGER NOT NULL,
  m TEXT NOT NULL,                -- the canonical record bytes (UTF-8 text), exactly as hashed
  leaf TEXT NOT NULL,             -- L = H(0x00 || m), lowercase hex
  built_at TEXT NOT NULL,
  built_by TEXT,                  -- null = intake (public API, no actor); the staff email on a work revision
  UNIQUE (case_code, revision)
);
CREATE INDEX case_manifests_case ON case_manifests (case_code, revision);
