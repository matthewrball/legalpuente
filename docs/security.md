# Security model

The adversary is a state that detains, surveils and confiscates. It may inspect phones at checkpoints, monitor networks, and pressure relatives inside Nicaragua. LegalPuente reduces harm. It does not make anyone safe. The rules below apply to the hackathon build; the final section lists what must happen before any real case.

**Default posture (team decision):** when a choice trades safety against convenience or capability, choose safety.

## On the phone

| Measure | Implementation | Limit |
|---|---|---|
| Quick exit | The red **Salir** button clears the in-memory draft and calls `location.replace()` to a neutral page. | The PWA remains installed. An encrypted draft (if a PIN was set) remains. |
| Encrypted draft | PBKDF2-SHA256 (310k iterations), then AES-256-GCM, in IndexedDB (`src/vault.ts`). Ten wrong PINs erase it. Auto-locks after 2 minutes in the background. | A 6-digit PIN stops casual inspection, not forensic brute force. Without a PIN, nothing is saved. |
| Sealed on the phone | Everything the person tells us is sealed before it leaves the phone. Testimony (answers, consent answers, urgency, contact preferences, evidence metadata) and evidence files go to the **testimony** key. The typed consent signature and the identity sheet go to the **identity** key. The API sees only an idempotency key, upload ids, an optional push endpoint and the status secret (`SubmissionSchema` is `.strict()`). | The server cannot triage by urgency; admin triages after decrypting in the browser. Losing the identity private key exposes every signer, so hold it with as few people as possible. Network metadata (IP address, timing) is still visible to the host. |
| Evidence | Images are re-encoded to strip EXIF/GPS (`src/evidence.ts`). Every file is hashed before and after stripping, then sealed before upload. Files leave the phone only with an explicit "Sí" to receiving evidence: if consent is changed to "No" after attaching files, the evidence step blocks until they are removed, and `submitDraft` refuses before any network call. Changing any consent answer voids the signature until the person signs again. | Video, audio and documents are not cleaned; the UI warns the person. |
| Private dictation | Whisper runs in a Web Worker (WebGPU or WASM). Audio stays in memory only. | The model and runtime download from Hugging Face and jsDelivr once, which reveals that the app is in use. Self-host them for production. |
| Wipe after submit | The vault is cleared once the API returns a receipt. The receipt screen shows the code and phrase once. | The person must write them down. |
| No trackers | No analytics, no CDN fonts. The CSP in the generated `_headers` limits third parties to the model hosts and the API. | |

## Sealed box (for backend and admin implementers)

`packages/schema/src/crypto.ts`, `alg = "ECDH-ES-P256+HKDF-SHA256+A256GCM"`:

1. The device creates an ephemeral P-256 key pair and performs ECDH with the organization public key (`kid`), giving a 32-byte shared secret (the x coordinate).
2. Key = HKDF-SHA256(IKM = shared secret, salt = empty, info = `"legalpuente/sealed-box/v1"`, L = 32).
3. AES-256-GCM with a 12-byte random IV, AAD = UTF-8 bytes of `kid`, and a 16-byte tag appended to the ciphertext.
4. Header `{alg, kid, epk: {kty, crv, x, y}, iv}`, base64url without padding. JSON boxes carry `ct` inline. Evidence uploads send the raw ciphertext bytes, and the header travels inside the sealed testimony at `evidence[].cipher`.

Decrypt in TypeScript with `openJson` / `openBytes`. In Python, use `cryptography`: `ec.ECDH()` → `HKDF(SHA256, 32, salt=None, info=b"legalpuente/sealed-box/v1")` → `AESGCM(key).decrypt(iv, ct, kid.encode())`.

## Keys

`pnpm keys:generate` creates two key pairs and writes both public keys to `apps/pwa/src/org-keys.json`, which is committed and pinned at build time so a compromised server cannot swap them. Private keys go to `.secrets/<kid>.private.jwk.json`, which is gitignored.

| Key | Opens | Who holds it |
|---|---|---|
| testimony (`lp-testimony-…`) | Testimony payloads and evidence files | Reviewers, and the environment where the AI pipeline runs |
| identity (`lp-identity-…`) | Consent signatures and identity sheets | As few people as possible, for recontact and confidential disclosure to mechanisms |

Share private keys only over Signal or a password manager, never over Slack or email. The keys in the repo today are **demo keys** for fictional data. Rotate them with `--force` before real use.

## API requirements

- Store `statusSecret` only as a slow salted hash and compare in constant time. `packages/server` uses PBKDF2-SHA256 (20,000 iterations) because Workers have no argon2id and cap CPU per request; the phrase has 55 bits of entropy. Unknown code and wrong phrase both return the same `404`. Status checks are rate limited per case code; IP addresses are never stored.
- Treat `clientSubmissionId` as an idempotency key.
- Never log request bodies. The admin API writes an audit entry for listing cases, every identity reveal, every evidence download, saved staff work and status changes.

## Staff portal

- Behind Cloudflare Access; the admin API verifies the Access token itself and refuses every request while Access is not configured.
- Staff unlock with a passkey (WebAuthn PRF). The PRF output decrypts a member key held encrypted on the server, and the organization keys are stored only sealed to members' public keys, so neither the server nor Cloudflare can open them. Unlocked keys live in the tab's memory only. Closing the tab, *Bloquear*, or 15 minutes without input erases them and every decrypted case.
- The server cannot check what a sealed grant contains, so authority over roles never comes from a member's own writes: only key admins (`KEY_ADMINS` secret) and members given a role by someone who has it may grant, save, revoke or remove for that role.
- A member's own key id and verification code are computed in their browser from the key their passkey opens, and their self-saves are sealed to that key, never to the server's copy. Before granting someone else, the holder checks that member's code with them outside the portal, so a compromised server cannot substitute its own key. Revocation stops future unlocks but cannot take back a key already opened; rotate keys for a real cut-off. As with any web app, whoever controls the served code could change it to copy keys after unlock; the portal's integrity rests on the Cloudflare account.
- Staff answers, notes and groups are sealed in the browser to the testimony key before saving; the server never holds them in the clear.
- The identity key is a separate grant, given only to specific people, and every reveal is audited.
- The page's CSP allows no third-party origin. AI drafting may only call a model on the staff member's own computer (`localhost`).
- See [admin.md](admin.md) for setup.
- Push and email messages must not contain case details.

## Open decisions

- A disguised app name and icon. The default posture says yes; it changes the home-screen identity, so it needs sign-off.
- Self-hosting the dictation model and ONNX runtime, for example on R2, since Cloudflare Pages rejects files over 25 MiB. The default posture says yes.
- Encrypting staff messages to the person (today they are plain text on the server, written without identifying details).

## Before any real case (non-negotiable, from the concept note)

Independent security assessment, data protection impact assessment, informed-consent review with survivors' representatives, key recovery and revocation, retention and deletion rules, protections for privileged communications, an incident response plan, and documented authorization for cross-border sharing. Confidential victim data must never train commercial models or be written to public or immutable infrastructure.
