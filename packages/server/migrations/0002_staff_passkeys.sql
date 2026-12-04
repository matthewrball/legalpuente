-- Passkey unlock. Each staff member has a key pair generated in their browser; the private half is stored here
-- encrypted under a key that only their passkey can derive (WebAuthn PRF). Organization private keys are stored
-- only sealed to a member's public key. Nothing in these tables opens a testimony without the member's passkey.

CREATE TABLE staff_members (
  email TEXT PRIMARY KEY,
  credential_id TEXT NOT NULL,
  prf_salt TEXT NOT NULL,
  kid TEXT NOT NULL UNIQUE,
  public_jwk TEXT NOT NULL,     -- {kty, crv, x, y}
  wrapped_key TEXT NOT NULL,    -- {iv, ct}: member private key under the PRF-derived key
  enrolled_at TEXT NOT NULL
);

CREATE TABLE staff_grants (
  email TEXT NOT NULL REFERENCES staff_members (email) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('testimony', 'identity')),
  sealed TEXT NOT NULL,         -- SealedBox of the organization key, to the member's kid
  granted_by TEXT NOT NULL,
  granted_at TEXT NOT NULL,
  PRIMARY KEY (email, role)
);

-- Whom a staff action was about (e.g. the member a key was granted to).
ALTER TABLE audit ADD COLUMN subject TEXT;
