# Security model

The adversary is a state that detains, surveils and confiscates. It may inspect phones at checkpoints, monitor networks, and pressure relatives inside Nicaragua. LegalPuente reduces harm. It does not make anyone safe. The rules below apply to the hackathon build; the final section lists what must happen before any real case.

**Default posture (team decision):** when a choice trades safety against convenience or capability, choose safety.

## On the phone

| Measure | Implementation | Limit |
|---|---|---|
| Quick exit | The red **Salir** button clears the in-memory draft and calls `location.replace()` to a neutral page. | The PWA remains installed. An encrypted draft (if a PIN was set) remains. |
| Encrypted draft | PBKDF2-SHA256 (310k iterations), then AES-256-GCM, in IndexedDB (`src/vault.ts`). Ten wrong PINs erase it. Auto-locks after 2 minutes in the background. | A 6-digit PIN stops casual inspection, not forensic brute force. Without a PIN, nothing is saved. |
| Sealed on the phone | Everything the person tells us is sealed before it leaves the phone. Testimony (answers, consent answers, urgency, contact preferences, evidence metadata) and evidence files go to the **testimony** key. The typed consent signature and the identity sheet go to the **identity** key. The API sees only an idempotency key, upload ids and the confirmation number (`SubmissionSchema` is `.strict()`). | The server cannot triage by urgency; admin triages after decrypting in the browser. Losing the identity private key exposes every signer, so hold it with as few people as possible. Network metadata (IP address, timing) is still visible to the host. |
| Evidence | Images are re-encoded to strip EXIF/GPS (`src/evidence.ts`). Every file is hashed before and after stripping, then sealed before upload. Files leave the phone only with an explicit "Sí" to receiving evidence: if consent is changed to "No" after attaching files, the evidence step blocks until they are removed, and `submitDraft` refuses before any network call. Changing any consent answer voids the signature until the person signs again. | Video, audio and documents are not cleaned; the UI warns the person. |
| Private dictation | Whisper runs in a Web Worker on WebAssembly. Audio stays in memory only. | The model downloads from Hugging Face once, which reveals that the app is in use. The ONNX runtime is served from our own origin. Self-host the model for production. |
| Wipe after submit | The vault is cleared once the API returns a receipt. The receipt screen shows the private code (`confirmationNumber`, "Su código privado · Solo para usted") once, with copy, image and print/PDF options, and below it the case reference ("Para el equipo"). The image and printout carry only the label, the code and the date: nothing naming the organization or what was reported. | The person must keep the code; we cannot recover it. A saved image or PDF stays on the phone, and the screen says so. |
| No way back in | Nothing the person sent can be read back from the app, by them or by anyone holding their phone or code. The private code only lets them add information, stored as a new case linked to the original. Staff never see it (the server keeps only its hash), so the receipt can promise that nobody from the team will ask for it. | The person cannot see how their case is going; they write to the team. |
| No trackers | No analytics, no CDN fonts. The CSP in the generated `_headers` limits third parties to the model hosts and the API. | |

## Sealed box (for backend and admin implementers)

`packages/schema/src/crypto.ts`, `alg = "ECDH-ES-P256+HKDF-SHA256+A256GCM"`:

1. The device creates an ephemeral P-256 key pair and performs ECDH with the organization public key (`kid`), giving a 32-byte shared secret (the x coordinate).
2. Key = HKDF-SHA256(IKM = shared secret, salt = empty, info = `"legalpuente/sealed-box/v1"`, L = 32).
3. AES-256-GCM with a 12-byte random IV, AAD = UTF-8 bytes of `kid`, and a 16-byte tag appended to the ciphertext.
4. Header `{alg, kid, epk: {kty, crv, x, y}, iv}`, base64url without padding. JSON boxes carry `ct` inline. Evidence uploads send the raw ciphertext bytes, and the header travels inside the sealed testimony at `evidence[].cipher`.

Decrypt in TypeScript with `openJson` / `openBytes`. In Python, use `cryptography`: `ec.ECDH()` → `HKDF(SHA256, 32, salt=None, info=b"legalpuente/sealed-box/v1")` → `AESGCM(key).decrypt(iv, ct, kid.encode())`.

## Keys

`pnpm keys:generate` creates two key pairs and writes both public keys to `apps/pwa/src/org-keys.json`, which is committed and pinned at build time so a compromised server cannot swap them. Day to day the private keys live only inside key holders' passkeys (sealed grants); the one other copy is an encrypted recovery kit in the organization's password manager (see [admin.md](admin.md)). If every key holder lost their passkey and the kit were lost too, testimony already sent could never be opened.

| Key | Opens | Who holds it |
|---|---|---|
| testimony (`lp-testimony-…`) | Testimony payloads and evidence files | Reviewers, and the environment where the AI pipeline runs |
| identity (`lp-identity-…`) | Consent signatures and identity sheets | As few people as possible, for recontact and confidential disclosure to mechanisms |

Share private keys only over Signal or a password manager, never over Slack or email. The production keys were generated on Dec 4, 2026; the earlier development keys are retired and only open local test data.

## Evidence commitments (OTS)

The [ciphertext-manifest and signed-batch pipeline](evidence-verifiability.md#implementation-status) was deployed on Dec 4, 2026 with anchoring disabled. This is not an independent security assessment. The [deployment record](admin.md#deployment-record-2026-12-04) distinguishes completed deployment from activation and unobserved production cron delivery.

- **Different key, different authority:** the optional Ed25519 batch-signing key signs registration records; it cannot decrypt testimony or identities. Unlike staff decryption keys, it is intended to live as `OTS_BATCH_SIGNING` on the cron Worker when deliberately enabled. Compromise of the signer or the served Worker code can enable dishonest future registrations. Key custody, independent public-key distribution, rotation and compromise records remain organizational responsibilities.
- **Custody, not truth:** SHA-256 digests cover exact stored ciphertext bytes. A manifest and signed batch bind those bytes to a registration claim; they do not establish authorship, capture time, factual truth, continuous custody, or completeness. A closed record alone supplies no external existence bound.
- **Narrow external disclosure:** only `SHA-256(D || nonce)` goes to explicitly configured calendars; the nonce is committed atomically with the signed record before network access and reused on staff resume. Manifests, individual object hashes and case contents are not sent. Requests still expose service metadata such as source address, timing and retries; blinding is not anonymity.
- **No verified state:** adapter status `bitcoin_attestation_present` and persisted state `attested` mean an attestation claim is present. The application does not check Bitcoin commitments or authenticate a block time. Synthetic fixtures and successful smoke tests do not supply a production timestamp.
- **Retention and history:** keep signed records, leaf material and private `.ots` proofs needed by other cases. Proof-bundle export, independent retained checkpoints and tombstone/deletion handling are not implemented. Chaining alone does not establish a unique, complete or fresh history, and disclosed proofs cannot be recalled.

Do not enable production calendars or generate/configure a production signing key as part of a local test. Use fictional data and ephemeral keys; the [offline runtime checks](admin.md#offline-ots-checks-and-handoff) intercept all Worker calendar requests. Follow the [operator guide](admin.md#opentimestamps) for deliberate activation and recovery. RFC 3161 and phone-side commitment changes are outside the current implementation scope.

## API requirements

- Store the confirmation number only as its SHA-256. It carries 80 random bits from the device's CSPRNG, so a leaked database does not reveal it and no slow hash is needed; the hash is also the lookup key. Wrong numbers are rate limited across all clients (100 per hour, then additions and checks answer `429` until the hour passes), because a per-client limit would need IP addresses, which are never stored. An attacker can therefore pause additions for everyone, never new cases; guessing stays out of reach either way. A per-IP rule in the Cloudflare WAF on `/v1/additions*` adds an edge limit without storing anything in D1.
- Treat `clientSubmissionId` as an idempotency key.
- Never log request bodies. The admin API writes an audit entry for listing cases, every identity reveal, every evidence download, saved staff work and status changes.

## Staff portal

- Behind Cloudflare Access; the admin API verifies the Access token itself and refuses every request while Access is not configured.
- Staff unlock with a passkey (WebAuthn PRF). The PRF output decrypts a member key held encrypted on the server, and the organization keys are stored only sealed to members' public keys, so neither the server nor Cloudflare can open them. Unlocked keys live in the tab's memory only. Closing the tab, *Bloquear*, or 15 minutes without input erases them and every decrypted case.
- The server cannot check what a sealed grant contains, so authority over roles never comes from a member's own writes: only key admins (`KEY_ADMINS` secret) and members given a role by someone who has it may grant, save, revoke or remove for that role.
- A member's own key id and verification code are computed in their browser from the key their passkey opens, and their self-saves are sealed to that key, never to the server's copy. Before granting someone else, the holder checks that member's code with them outside the portal, so a compromised server cannot substitute its own key. Revocation stops future unlocks but cannot take back a key already opened; rotate keys for a real cut-off. As with any web app, whoever controls the served code could change it to copy keys after unlock; the portal's integrity rests on the Cloudflare account.
- Staff answers, notes and groups are sealed in the browser to the testimony key before saving; the server never holds them in the clear.
- The identity key is a separate grant, given only to specific people, and every reveal is audited.
- The page's CSP allows no third-party script. AI drafting may only call a model on the staff member's own computer (`localhost`). Staff transcription downloads Whisper's weights from Hugging Face (the only third-party host in `connect-src`); the runtime is same-origin, and audio and transcripts stay in the browser except inside the sealed case work.
- See [admin.md](admin.md) for setup.
- Email or messages sent to a person must not contain case details. The app sends none: the person's handles exist only inside the sealed identity sheet, so emailing a confirmation number would need the address in the clear and an email provider, which is an open decision.

## Open decisions

- A disguised app name and icon. The default posture says yes; it changes the home-screen identity, so it needs sign-off.
- Self-hosting the dictation model and ONNX runtime, for example on R2, since Cloudflare Pages rejects files over 25 MiB. The default posture says yes.
- Emailing the confirmation number. It would need the person to send their address in the clear, with their consent, and a third-party email provider; today the number is shown on screen only.

## Data handling

Confidential victim data must never train commercial models or be written to public or immutable infrastructure.
