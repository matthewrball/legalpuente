-- LegalPuente case store. Everything a person told us is stored as sealed boxes (JSON text) that only the
-- organization's private keys open. Plaintext columns are limited to what the API needs to operate.

CREATE TABLE cases (
  case_code TEXT PRIMARY KEY,
  client_submission_id TEXT NOT NULL UNIQUE,
  received_at TEXT NOT NULL,
  schema_version INTEGER NOT NULL,
  testimony TEXT NOT NULL,          -- SealedBox, testimony key
  consent_signature TEXT NOT NULL,  -- SealedBox, identity key
  identity TEXT,                    -- SealedBox, identity key
  push TEXT,                        -- Web Push subscription JSON, if the person allowed notifications
  secret_hash TEXT NOT NULL,        -- pbkdf2-sha256$iterations$salt$hash of the status secret
  status TEXT NOT NULL,
  status_updated_at TEXT NOT NULL,
  work TEXT,                        -- SealedBox, testimony key: staff answers, notes, groups
  work_updated_at TEXT,
  work_updated_by TEXT
);

CREATE TABLE evidence (
  upload_id TEXT PRIMARY KEY,
  case_code TEXT REFERENCES cases (case_code),
  size INTEGER NOT NULL,
  uploaded_at TEXT NOT NULL
);
CREATE INDEX evidence_case ON evidence (case_code);

-- Messages from staff to the person, shown on the status screen. Never identifying details.
CREATE TABLE messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  case_code TEXT NOT NULL REFERENCES cases (case_code),
  at TEXT NOT NULL,
  body TEXT NOT NULL,
  author TEXT NOT NULL
);
CREATE INDEX messages_case ON messages (case_code, id);

-- Failed status checks per case code, for rate limiting. No IP addresses are stored.
CREATE TABLE status_failures (
  case_code TEXT NOT NULL,
  at TEXT NOT NULL
);
CREATE INDEX status_failures_case ON status_failures (case_code, at);

-- Who did what in the admin portal.
CREATE TABLE audit (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  at TEXT NOT NULL,
  actor TEXT NOT NULL,
  action TEXT NOT NULL,
  case_code TEXT
);
CREATE INDEX audit_case ON audit (case_code, id);
