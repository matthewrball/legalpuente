# Staff portal and API

Submissions arrive sealed. The server stores them as received and cannot read them. Staff open them in the portal, in their own browser, with the organization's private keys.

| Piece | Where | Hosting |
|---|---|---|
| Ingestion API (`/v1/*`) | `packages/server/src/public.ts`, mounted by `apps/pwa/functions/v1/[[path]].ts` | Same Cloudflare Pages project as the PWA (`legalpuente`), so the app talks only to its own origin |
| Admin API (`/api/*`) | `packages/server/src/admin.ts`, mounted by `apps/admin/functions/api/[[path]].ts` | Pages project `legalpuente-admin`, behind Cloudflare Access |
| Staff portal | `apps/admin` | Same project as the admin API |
| Case store | D1 database `legalpuente` (`packages/server/migrations`) | Shared by both projects |
| Evidence blobs | R2 bucket `legalpuente-evidence` | Shared by both projects |
| OTS cron Worker | `workers/ots` | Worker `legalpuente-ots`, hourly upgrades + the daily close at 04:00 UTC; shares the D1 database and R2 bucket |

```mermaid
flowchart LR
  Phone["PWA on the phone<br/>seals testimony + evidence"] -->|"POST /v1/submissions, /v1/additions<br/>POST /v1/evidence"| Pub["Public API<br/>legalpuente.pages.dev"]
  Pub --> D1[("D1: sealed boxes,<br/>status, audit")]
  Pub --> R2[("R2: sealed evidence")]
  Staff["Staff browser<br/>keys in memory only"] -->|"Cloudflare Access"| Adm["Admin API<br/>legalpuente-admin.pages.dev"]
  Adm --> D1
  Adm --> R2
  Staff -.->|"optional, drafting"| LLM["Model on the staff<br/>member's own computer"]
```

## What the server can and cannot see

- **Sees:** case code (the "case reference" on the person's receipt), when it arrived, status, which case an addition belongs to, upload sizes, a SHA-256 of the person's private code (`confirmationNumber`), the audit log (who did what, when), and every sealed object's digest (case manifests, below — digests of ciphertext, never contents). The private code itself is never stored, so no one in the portal can see it; each case header says so, and that staff must never ask for it.
- **Cannot see:** answers, urgency, violation type, consent answers, signature, identity sheet, evidence, staff notes, staff answers, groups. Staff work is sealed in the browser to the testimony key before it is saved.
- **Never stores:** IP addresses, or the numbers people tried. Wrong confirmation numbers are rate limited for everyone at once (100 per hour, then additions pause until the hour passes; new cases are never affected), because a per-person limit would need IP addresses.
- **Gives nothing back to the person:** there is no status check. A confirmation number only lets the person add information, stored as a new case linked to the original (`appendsTo` / `additions` in the case list). Status is for staff only; to reach the person, use the contact handles in the identity sheet.

## Keys

- **Signing in and unlocking:** staff sign in with an allowed email (Cloudflare Access: Google, or a one-time code sent to their email), then unlock with their **passkey** (Touch ID, Face ID or a security key). Staff never handle key files.
- **How the passkey unlocks without the server holding the keys:** each staff member sets up a passkey once.
  - The browser creates a member key pair. The private half is encrypted with a key derived from the passkey's PRF output, which only that passkey can produce.
  - A colleague who already holds a key seals it to the new member's public key (*Equipo → Dar acceso*).
  - The server stores only those encrypted blobs; it cannot open any of them.
  - **Verification code:** each member's code comes from their own key, computed in their browser after they set up or use their passkey, never from the server's copy. It shows on their unlock screen and next to their name in *Equipo*. Before granting, the holder confirms the code with that person outside the portal: in person, by phone or on Signal. This stops a compromised server from swapping in its own key to receive the grant. If the server ever lists a different key than the one a member's passkey opens, the portal refuses to continue and says so.
- **In memory only:** unlocked keys live in the tab's memory. Closing the tab, pressing *Bloquear*, or 15 minutes without input erases them and every decrypted case. Unlocking again is one passkey prompt.
- **Two roles:** *Casos* (the testimony key) opens cases and evidence. *Identidades* (the identity key) opens names, signatures and contact details, and is granted separately to as few people as possible. Each identity reveal is written to the audit log with the staff member's email. So are passkey setups, grants and revocations.
- **Who can manage access:** the server cannot see what a grant contains, so it trusts who wrote it.
  - **Key admins** are the starting point: the emails in the `KEY_ADMINS` secret of the `legalpuente-admin` Pages project (comma-separated; locally in `apps/admin/.dev.vars`). Change it with `wrangler pages secret put KEY_ADMINS --project-name legalpuente-admin`.
  - A member can give, save or take away a role only if they are a key admin or someone with that role gave it to them. Restoring keys from the recovery kit to your own passkey follows the same rule, so a signed-in member without the role cannot give themselves authority.
  - Removing a member needs every role that member has. Only a key admin can revoke or remove another key admin.
  - Setting up a new passkey removes that member's roles until someone gives them again; key admins keep their authority.
- **First setup (done Dec 4, 2026):** the production keys were sealed directly to the first key admin's passkey after they confirmed their verification code out of band. Everyone else gets access from a holder in *Equipo*.
- **Revoking:** removing someone's access stops their future unlocks. They may already have copied the key, so a real cut-off means rotating the keys.
- **Browsers:** current Chrome or Safari, with a passkey stored in iCloud Keychain or Google Password Manager. Some password managers and security keys cannot derive keys (no PRF support); the portal says so.
- **Recovery kit:** the only copy of the production keys (`lp-testimony-20261204-3f687de4`, `lp-identity-20261204-c17aef64`) outside passkeys is one encrypted kit (`scripts/make-recovery-kit.mjs`: AES-256-GCM under a PBKDF2 passphrase), kept in the organization's password manager with its passphrase. It is used only when no key holder can unlock: open `#/recovery` on the portal, type the passphrase, choose the kit. Keep at least two key holders with synced passkeys so this stays an emergency. The earlier development keys are retired to `.secrets/dev-keys/` and only open local test data.

## OpenTimestamps

The OTS part of the [evidence-commitment design](evidence-verifiability.md), as a stateless adapter (`packages/ots`), its persistence/staff caller (`packages/server/src/ots.ts`) and the daily close (`packages/server/src/close.ts`). Staff endpoints live under Access; registration, upgrades and proof downloads have staff audit entries. The zero-HTTP cron Worker instead writes machine-attributed records and heartbeats. There is no phone-facing OTS endpoint or receipt.

**Last recorded production state (Dec 4, 2026): deployed dark, not activated.** Migrations 0005–0008, both APIs and the Worker were deployed with the existing D1/R2 bindings. Worker OTS secrets were unset. Production cron delivery remains unobserved after hosting-account access disappeared during follow-up; see the [deployment record](#deployment-record-2026-12-04). Deployment acceptance and local smoke tests are not evidence of successful anchoring.

For deployment/operations takeover, use the [handoff to Matt](ots-deployment-handoff.md). Matt can perform the remaining checks using his own authorized account; restoring `samo_chat@proton.me` is needed only if Samo should resume Cloudflare work.

- **`D` is computed by the configured daily close (A3).** Case manifests (below) register digests of stored ciphertext at intake and on changed sealed-work saves. When enabled, open revisions are frozen at 04:00 UTC into a signed batch record, and `D = H(R || s)` covers that record and its signature (see *The daily close* below). Only its blinded commitment goes to calendars — a custody claim, never a truth claim. A staff member can also register a 64-character hex digest manually; the close registers its own `D`s under its machine identity. No case should be described as timestamped beyond what independently checked proof material establishes; the application itself has no verified state.
- **Endpoints:** `POST /api/ots/batches` (register a digest and submit it), `GET /api/ots/batches` (list with recent per-calendar failures), `POST /api/ots/batches/:id/upgrade` (one upgrade attempt), `GET /api/ots/batches/:id/proof` (the standard `.ots` bytes). Registering, upgrading and downloading proofs is open to everyone behind Access, audited as `register_ots_batch`, `upgrade_ots_batch` and `download_ots_proof`.
- **What leaves:** only the blinded `SHA-256(D || nonce)` goes to calendars. The nonce is made and committed to D1 at registration, before the first network byte, and reused for every attempt on that batch; registering the same digest again resumes (nothing accepted yet) or replays (a proof exists) instead of making a second blinded commitment.
- **States:** `registered` → `pending` (a calendar returned an acceptable proof) → `attested`. R2 proof bytes (`ots/` prefix) are the source for the persisted state, which is a conservative one-way index and can lag the proof. `attested` corresponds to adapter inspection status `bitcoin_attestation_present`: a Bitcoin attestation **claim**, not Bitcoin verification or an authenticated UTC time. A closed/signed record is not itself an external timestamp.
- **Failures are rows, not rewrites.** Unacceptable per-calendar answers are kept in `ots_attempts` with codes (timeouts, bad responses, untrusted calendars). The upgrade loop prunes attempts to the most recent 100 for each batch it processes. A failed submission leaves the batch `registered`; a failed upgrade keeps the earlier proof.
- **The loop is hardened:** `attested` is terminal (the loop stops polling it); each upgrade writer claims its batch, preventing staff/cron upgrade races. Real failures back off from one hour up to a day. A calendar answering 404 on an upgrade is *waiting*, not failure: it is recorded without backoff. Each invocation attempts to write an `ots_runs` heartbeat (shown as `lastRun` in the batch list), including unavailable-configuration reasons; rows are pruned after a week. A missing/stale heartbeat requires investigation of scheduling, runtime and database-write failures — it is not by itself proof the Worker is dead.
- **Configuration:** `OTS_CALENDARS` on the `legalpuente-admin` Pages project is a comma-separated list of exact HTTPS calendar bases. Registration and upgrade require it and the R2 binding; unavailable configuration/storage returns 503. Listing remains available behind Access while disabled, and proof downloads require R2 and an accepted stored proof, not the calendar secret. There are no default calendars: only listed bases are contacted, including URLs found inside proofs.
- **Retention:** proofs sit in the evidence bucket under `ots/`, but they must outlive their cases' evidence (other cases' inclusion paths can pass through shared tree material, and disclosed proofs cannot be recalled). When evidence is deleted per the retention policy, the `ots/` prefix is retained.
- **Scheduling (D2c):** upgrades run hourly and the daily close runs at 04:00 UTC (one batch per UTC calendar date), both in the `legalpuente-ots` Worker (`workers/ots`, cron table `["0 * * * *", "0 4 * * *"]`). It is a dumb, scheduled, zero-HTTP shell around `runOtsUpgrades` and `closeBatch` — its bundle contains no admin routes, no auth and no HTTP surface, only the loop and the close (verify with `esbuild --bundle` before believing that). It writes no audit rows (it has no actor); its record is the failures in `ots_attempts` and one `ots_runs` heartbeat row per invocation, shown as `lastRun` in the batch list. `OTS_CALENDARS` is a secret **on the Worker too**, and must be the same list as the admin project's: a calendar missing from the Worker's list simply means that path never anchors (the proof honestly keeps its pending path), but the lists should never drift. `OTS_BATCH_SIGNING` (the close's signing key, below) is a secret **on the Worker only**. Until `OTS_CALENDARS` is set, each hourly invocation records one `ots_runs` row with reason `ots_unavailable` and nothing else happens; until `OTS_BATCH_SIGNING` is set, each 04:00 close records one row with reason `batch_signing_unavailable` and nothing is closed.
- The close is the one **machine** submitter (D-C, flipped at A3 by explicit decision): each configured daily close registers its own `D` and submits its blinded commitment as `worker:legalpuente-ots` in `registered_by` — never in the staff audit log. Staff can also register/resume through the admin API. The hourly loop never submits, so a batch left `registered` by an outage or interruption waits for staff resume; registrations older than an hour are counted as stuck in the heartbeat.

### Case manifests

The register step of the same proposal (A2). One row per revision in `case_manifests` (migration 0007), append-only, `UNIQUE (case_code, revision)`.

- **What a manifest is:** the SHA-256 and byte length of every sealed object's *exact stored bytes* — R2 evidence objects and the stored text of the sealed `testimony` / `consent` / `identity` columns (work, once it exists) — in a canonical record (RFC 8785, restricted; tree material per RFC 6962 2.1). It registers digests of ciphertext: a custody claim, never a truth claim. Nothing leaves the system at registration time — `D` only exists once the daily close (A3) computes it, and what leaves then is only its blinded commitment (see above).
- **Intake:** registered inside the case's insert transaction, so a case without its manifest cannot exist; a retried submission never rebuilds one (nothing changed). If an already-stored evidence object cannot be read back (bucket unbound: `evidence_storage_unavailable`; object missing: `evidence_mismatch`), the answer is 503 and *nothing* is stored — a manifest can never list less than every sealed object the case has, so the phone resends. Additions are new cases; each carries its own intake manifest.
- **Work saves:** changed sealed work appends a revision covering the case's full object set, the new work text included. Rows are append-only — an earlier revision keeps the digests of the bytes it registered; corrections are new revisions, never rewrites. A sequential save of unchanged bytes only updates bookkeeping. Cases that predate the table get revision 0 at their first work save; repeated conflicting saves return 409 `work_changed`.
- **Concurrent saves of identical bytes register one revision.** The manifest insert is gated on its own batch's guarded update having matched a row (`changes() = 1`), not only on the column holding the new bytes. A save that read the case before a competing save of the same bytes committed, and read `MAX(revision)` after it, therefore registers nothing, re-reads and bookkeeps. `manifest.test.ts` forces that interleaving deterministically. Fixed Dec 4, 2026; production `case_manifests` held only one revision-0 row when the fix was made, so no extra revision had been registered and no history was rewritten.
- **Nothing else changes at registration time:** no new endpoint, no new audit action (intake has no actor; `save_work` was already audited), nothing public, nothing leaves D1 — the daily close (A3) is what later takes the day's material out, as one blinded commitment. The rows hold no plaintext: canonical records over digests, case codes, revision numbers, timestamps, and (on work revisions) the saving staff email.
- **Retention:** manifests are D1 rows tied to their case rows. Once the configured daily close puts a revision into a batch (`batch_number` set), it is frozen: no code path rewrites or deletes it. Being closed is not proof of external anchoring. The proposal's *Remove* rules (retain the tree material other proofs need, register tombstones) are **not** implemented yet; until they are, treat closed rows like the `ots/` prefix — they fall under the same retention-for-proofs policy.

### The daily close (A3)

The signing step of the same design. When deliberately configured, `closeBatch` (`packages/server/src/close.ts`) runs at 04:00 UTC, closes the open revisions in registration order and signs one batch per scheduled UTC-date slot — an empty one closes too, with root `H(empty)`. The slot is a custodian claim, not independently authenticated intake time.

- **What it does:** freezes the day's leaf set (every manifest revision not yet in a batch, in registration order), builds the RFC 6962 tree, signs the batch record `R` — protocol version, log ID, the signing key's `kid`, the batch number (advancing by one), the scheduled UTC slot, the leaf count, the root, and the previous record's `D` (null for the genesis record) — then computes `s = Ed25519.Sign(sk, UTF8("legalpuente/batch/v1") || 0x00 || R)` over the exact canonical record bytes, and `D = H(R || s)`. The record row (`ots_batch_records`, migration 0008) keeps `R`'s exact bytes, the raw 64-byte signature, `D`, and the closing machine's identity; it is append-only in the database itself (triggers refuse every `UPDATE` and `DELETE`), and each closed manifest row freezes its `batch_number` and `leaf_index` at the same instant. Signed material is never rewritten.
- **A custody claim, never a truth claim:** `D` covers a tree root over digests of stored ciphertext — never a plaintext, never a truth. "Attested" still only ever means the stored proof bytes contain a Bitcoin attestation claim; nothing is ever "verified".
- **One close per slot:** real constraints (`UNIQUE (slot)`, `UNIQUE (d)`, the primary key) plus guarded marking make a race safe: the loser marks nothing, signs nothing into the log, and records one visible `ots_runs` row with reason `close_lost_race` — nothing partial can survive. A revision landing between a close's read and its commit closes the next day (a missed cutoff, never a silent tree change).
- **The machine submits, honestly:** the close registers `D` and submits its blinded commitment itself (`worker:legalpuente-ots` in `registered_by`, never in the audit log). If every calendar fails at close time, nothing is lost: the record exists, `D` waits `registered` for a staff resume, the per-calendar failures are `ots_attempts` rows, and the close's run row records the failed submit — a reason row, never a rewritten history.
- **Crash boundary:** the leaf markings, exact signed record, `D` registration and nonce now commit in one D1 transaction. Registration failure rolls all of them back. A process stop or lost acknowledgement after commit leaves a `registered` D with its original nonce, available for staff resume; a duplicate daily close never recreates the record or nonce. The hourly loop only reports stuck registrations and upgrades pending proofs — it does not submit them.
- **The signing key:** an Ed25519 key generated by `pnpm batch-key:generate` (writes `.secrets/<kid>.batch-signing.secret.json`, mode 0600, gitignored, plus the public key) and set as the Worker secret `OTS_BATCH_SIGNING` — the secret JSON is exactly `{"kid": ..., "jwk": <private Ed25519 JWK>}`. Never commit anything in `.secrets/`. Rotation is a new key and a new `kid`: generate, set the new secret, and record the old and new kids in the custodian records — old records keep the `keyId` that actually signed them. **Custody (decided Dec 4, 2026):** Matt holds the current key, `lp-batch-20261204-55b4fd44`. The intended copies are the Worker secret and the organization's password manager. As of activation, the password-manager import was still pending and the generated files remained in the custodian's local `.secrets/`; delete the local private key only after the import is confirmed. Its public key is published at `https://legalpuente.pages.dev/keys/batch-signing/<kid>.json` (one file per kid; old files stay for old records). That copy is served by the same host as the app, so anyone who can deploy the PWA could swap it: verifiers should compare it against the copy the custodian keeps in the password manager.
- **Dark until deliberate:** without `OTS_BATCH_SIGNING` each close records one `ots_runs` row with reason `batch_signing_unavailable` and nothing is closed; without `OTS_CALENDARS`, reason `ots_unavailable`. Nothing anchors until the team sets the production secrets.

## Cloudflare account and access

Everything runs in the project lead's personal Cloudflare account, not an organization's. Deploying or changing settings needs a Cloudflare login with access to that account.

The hosting account is `e73218389ce199781c1676b3721ffaca` (display name `Matt@coinsure.io's Account`). The OTS Worker pins it with `account_id` in its Wrangler configuration; Pages configurations reject `account_id`, so the two Pages deploy scripts set `CLOUDFLARE_ACCOUNT_ID` instead, and Pages commands run by hand need it exported. Deployment and operations are owned by Matt, using his own login. An exported `CLOUDFLARE_ACCOUNT_ID` must match that id; do not target a member's personal account instead. Account and resource ids are not secrets.

- **R2:** bucket `legalpuente-evidence`, bound as `EVIDENCE` in the two Pages configurations and the OTS Worker configuration.
- **D1:** database `legalpuente`; its id is in all three `wrangler.toml` files. Apply new migrations with `cd apps/pwa && npx wrangler@4 d1 migrations apply legalpuente --remote`.
- **Cloudflare Access:** application *LegalPuente staff portal* covers `legalpuente-admin.pages.dev` and `*.legalpuente-admin.pages.dev` (preview deployments). Sessions last 12 hours. Login: a one-time code by email, or Google. The team domain and the application's AUD tag are `[vars]` in `apps/admin/wrangler.toml`; neither is secret. The admin API verifies the Access token on every request and refuses everything if they are missing.
- **Adding or removing staff:** Zero Trust → Access controls → Policies → *LegalPuente staff* → Include → Emails. Changes take a minute or two to apply.

## Deploy

```sh
pnpm --filter @legalpuente/pwa run deploy     # PWA + public API
pnpm --filter @legalpuente/admin run deploy   # staff portal + admin API
pnpm --filter @legalpuente/ots-worker run deploy   # OTS cron Worker: hourly upgrades, 04:00 UTC close
```

Run these logged in to the account above (`npx wrangler@4 login`, or `CLOUDFLARE_ACCOUNT_ID` set when the login sees several accounts). Before any remote write, check `wrangler whoami`, `wrangler pages project list`, `wrangler d1 list` and `wrangler r2 bucket list`: the selected account must contain both Pages projects, the configured D1 id and the evidence bucket. A missing resource or permission error is a deployment blocker, not proof the configured resource is invalid. Do not create replacement production resources or change ids to match whichever account happens to be logged in.

Cron Triggers are available on both Workers Free and Paid plans; check the account's [trigger, CPU and subrequest limits](https://developers.cloudflare.com/workers/platform/limits/) against expected batch load, not just deployment acceptance. [New or changed triggers can take up to 15 minutes to propagate](https://developers.cloudflare.com/workers/configuration/cron-triggers/), and scheduled invocations can be missed during propagation. A manual scheduled-handler test does not prove automatic cron delivery.

The OTS migrations (0005–0008) apply like every other migration, from `apps/pwa` (`d1 migrations apply legalpuente --remote`). Deploying code or applying migrations does **not** require setting either OTS secret.

### Deliberate activation

Keep OTS secrets unset for a dark deployment. Before activation, restore/confirm hosting-account membership, observe natural cron heartbeats, approve the calendar allowlist, settle signing-key custody and independent public-key retention, and assess expected batch load against plan limits. Do not generate a production signing key as part of a local smoke test.

Only after team approval, set the calendar list on **both** the admin Pages project and Worker, and the signing key on the **Worker only**. From the repository root, with `CLOUDFLARE_ACCOUNT_ID` exported as above (the Worker also pins it), these commands prompt privately for the value:

```sh
export CLOUDFLARE_ACCOUNT_ID=e73218389ce199781c1676b3721ffaca
(cd apps/admin && npx -y wrangler@4 pages secret put OTS_CALENDARS --project-name legalpuente-admin)
pnpm --filter @legalpuente/admin run deploy                       # apply the Pages binding change
(cd workers/ots && npx -y wrangler@4 secret put OTS_CALENDARS)       # same approved list
(cd workers/ots && npx -y wrangler@4 secret put OTS_BATCH_SIGNING)   # batch-key:generate secret JSON
```

Set the Worker signing secret last. Treat this sequence as activation, not a routine deploy step. Keep the custodian public key independently available to authorized reviewers, and retain old public keys and rotation records for old signed batches. See [the daily close](#the-daily-close-a3) for the secret format and key-generation command.

**Pausing OTS:** unset `OTS_CALENDARS` on the Worker and the admin Pages project, then redeploy admin so its binding change applies. Every outbound path checks the calendar list: the daily close records `ots_unavailable` and closes nothing, the hourly loop stops upgrading, and staff register/upgrade answer 503. Keep `OTS_BATCH_SIGNING` set: deleting it stops only the daily close, leaves upgrades and staff requests running, and drops the live key binding. Resume by setting the same approved list again, in the activation order above.

```sh
export CLOUDFLARE_ACCOUNT_ID=e73218389ce199781c1676b3721ffaca
(cd workers/ots && npx -y wrangler@4 secret delete OTS_CALENDARS)
(cd apps/admin && npx -y wrangler@4 pages secret delete OTS_CALENDARS --project-name legalpuente-admin)
pnpm --filter @legalpuente/admin run deploy
```

### Deployment record (2026-12-04)

**Deployed dark to the existing production resources**, as `samo_chat@proton.me` in account `e73218389ce199781c1676b3721ffaca`, from commit `34f5114`:

- Applied pending D1 migrations 0005–0008 to `dc7c73c5-aa26-4f71-a964-91f0aac17c73`; subsequent listing reported no pending migrations, and a metadata query confirmed both append-only triggers. No case contents were read or synthetic cases submitted.
- Worker `legalpuente-ots`: version `96f4e458-26eb-4aa7-b12d-a285791288c5`, uploaded at 17:58 UTC with the existing D1 database and `legalpuente-evidence` R2 bucket bound. Cloudflare accepted both schedules (`0 * * * *`, `0 4 * * *`).
- Public Pages deployment: `https://a110e747.legalpuente.pages.dev`; production alias `https://legalpuente.pages.dev` returned 200.
- Admin Pages deployment: `https://9796262f.legalpuente-admin.pages.dev`; production portal and `/api/ots/batches` returned 302 for unauthenticated requests, preserving the Access boundary. Authorized staff operations were not exercised by these checks.
- Worker secret list was `[]`; initial post-deploy metadata showed zero closed batches, OTS registrations and heartbeat rows. Calendars and signing key were not configured. Deployment acceptance and routing checks do not establish automatic cron delivery or successful signing/anchoring; observe a natural heartbeat after schedule propagation before relying on it.
- At 18:01 UTC, a follow-up heartbeat query returned D1 authorization error 7403. A subsequent `whoami` still identified `samo_chat@proton.me` but no longer listed the hosting account, and its database listing returned authentication error 10000. No natural cron heartbeat was observed before this access change. Restore account membership before continuing authenticated checks; these later authorization failures do not undo the completed migrations/deployments or establish that the running Worker failed.
- Pre-deploy typecheck, all 296 tests (including four local workerd checks), and both builds passed. Unit suites were run serially after the known unrelated admin timing assertion flaked under parallel load; no test thresholds or code were changed.

**Manifest race fix (Dec 4, ~18:47 UTC)**, deployed by Matt from commit `ee672fd`: admin Pages deployment `https://77dc0c5d.legalpuente-admin.pages.dev` (production). The portal and `/api/ots/batches` still returned 302 to Access for unauthenticated requests, and `https://legalpuente.pages.dev` returned 200. Only the admin API changed, so the public Pages project and the Worker (`96f4e458`) were not redeployed. Before the deploy, the read-only checks found no pending migrations, Worker secrets `[]`, one `case_manifests` row (revision 0) and no `ots_runs` heartbeat rows yet. Pre-deploy typecheck, 293 package tests, four local workerd checks and both builds passed.

**OTS activated (Dec 4, ~19:10 UTC)** by Matt, after a natural hourly heartbeat (`19:00:58Z`, reason `ots_unavailable`) confirmed scheduled delivery while dark:

- Calendars (`OTS_CALENDARS`, same list on the admin Pages project and the Worker): `https://alice.btc.calendar.opentimestamps.org`, `https://bob.btc.calendar.opentimestamps.org`, `https://finney.calendar.eternitywall.com`, `https://btc.calendar.catallaxy.com`. Each answered HTTP 200 before configuration.
- Public key published with PWA deployment `https://62a42dd2.legalpuente.pages.dev` (commit `63711c4`); admin redeployed as `https://1f2dd8b9.legalpuente-admin.pages.dev` to apply its calendar binding; Worker `OTS_BATCH_SIGNING` set last. Worker secret names after activation: `OTS_BATCH_SIGNING`, `OTS_CALENDARS`.
- Capacity: the account is on the Workers Free plan. This Worker uses 2 cron triggers; a close submits to 4 calendars (4 subrequests) and current load is one case manifest. CPU per invocation was not measured in production; check it in the Worker's observability after the first closes.
- The first daily close is the 04:00 UTC slot on Dec 5. A stored `pending` receipt shows only that a calendar accepted the commitment. `attested` shows only that the stored proof contains a Bitcoin attestation *claim*. Neither is an independently verified Bitcoin anchor: that needs the `.ots` proof checked against Bitcoin block headers by a verifier the application does not provide.

**Earlier wrong-account attempt:** before access was granted, the session used account `61c18464d6685ff58fe2f72ee1032d18` (`matseoi@dragonmen.org`), which had neither LegalPuente Pages project nor the configured database. PR #6 incorrectly changed the database id; PR #7 restored the original bindings. That attempt created a separate D1 database (`0e9fd248-073a-4607-a75a-06db96139944`, migrations 0001–0008 applied) and Worker version `36b00b8c-def9-46bd-b7dd-362592449212` without R2 or secrets. Two manual remote-preview reason rows there are not production tests. Those separate resources were not deleted and are not used by the production deployment above.

## Local development

```sh
cp apps/admin/.dev.vars.example apps/admin/.dev.vars          # DEV_ADMIN_EMAIL, honored only on localhost
(cd apps/pwa && npx wrangler@4 d1 migrations apply legalpuente --local --persist-to ../../.wrangler/state)
pnpm --filter @legalpuente/admin api    # admin API + built portal on :8789, local D1 in .wrangler/state
pnpm --filter @legalpuente/admin dev    # portal with hot reload on :5174, proxies /api to :8789
```

Example cases for the portal (fictional): `pnpm --filter @legalpuente/server seed -- --api <PWA origin> [--only <key>,<key>]` seals and submits them with the public keys in `apps/pwa/src/org-keys.json`, and writes the case codes and confirmation numbers to `.secrets/seeded-cases.json`. Some examples include dictated answers: the script speaks them with a macOS voice (`say`), so staff can listen to the recording and transcribe it. Other options: `--dry-run --gaps` lists unanswered questions; `--org-keys .secrets/dev-keys/org-keys.dev.json --record <file>` seeds local data; `--rewrite-sql <file>` updates cases already seeded in place (same codes, staff work and status) through SQL applied with `wrangler d1 execute --file`.

### Offline OTS checks and handoff

```sh
pnpm --filter @legalpuente/server test                  # intake, manifests, signing, races and crash recovery
pnpm --filter @legalpuente/ots-worker test:runtime      # local workerd + D1 + R2; no login or remote resources
pnpm typecheck && pnpm test && pnpm build               # includes the runtime smoke tests
```

The runtime smoke builds the actual zero-HTTP Worker and checks that its dependency graph excludes Hono, JOSE and Zod. It applies all migrations to disposable local D1, uses local R2 and ephemeral fictional signing keys, and intercepts all Worker outbound requests at a fictional calendar. It checks both dark cron paths, seeded leaf ordering and the signed root, raw signature and `D`, the blinded request, stored proof, duplicate-slot handling, an empty chained successor, append-only triggers, registry-write rollback, redirect rejection, waiting on 404, and a synthetic attestation-presence transition. The root test command runs this smoke after the package suites, avoiding runtime startup contention with timing-sensitive unit tests. The fixtures are not Bitcoin validation. The tests do not establish production deployment, automatic cron delivery, or production capacity.

Before activation, the operator needs existing hosting-account access (Matt can use his own), an approved calendar list, signing-key custody and independent public-key retention. No real key is generated or configured by these tests. Missed-cutoff response, independent checkpoints, proof-bundle export and deletion/tombstone handling remain separate work; RFC 3161, Bitcoin verification and phone-side changes are out of the current implementation scope.

**Recovery after activation:** through the Access-protected admin API, list batches (`GET /api/ots/batches`) and inspect the heartbeat and failure codes. For a D left `registered`, an authorized staff member resumes it with `POST /api/ots/batches` and the same `{"digest":"<existing D>"}`. This reuses the persisted batch id and nonce. For `pending`, use the upgrade endpoint or wait for the hourly loop; `attested` means presence of a claim only. Never regenerate signed bytes, invent a new digest for a failed submission, or overwrite an old record. A missing daily record is not repaired by the upgrade loop: investigate the cutoff failure; the next scheduled close includes still-open revisions, without claiming a timestamp for the missed slot.

## Transcribing voice recordings

When the phone could not transcribe a dictated answer, the account shows *Transcript pending*. Beside the answer (and in *Evidence*), *Transcribe on this computer* decrypts the recording as playback does, decodes it to 16 kHz mono and runs multilingual Whisper small (8-bit, `onnx-community/whisper-small`, about 250 MB downloaded once from Hugging Face) in a Web Worker, 28-second windows at a time, with progress and cancel. Spanish is the default; *Detect language* picks it from the first words. The text lands in an editable box to check against the recording; *Type it by hand* opens the same box while the recording plays. *Save work* seals the transcript with the case work (`CaseWorkPayload.transcripts`, by evidence upload id, with who saved it and when). The draft case file then uses it for the answer, labelled as transcribed by the team from the voice recording. On a recent Mac a one-minute recording takes about 30 seconds once the model is cached.

## Drafting with a local model

The draft case file is built from the answers in the browser. The optional *Redacción asistida* panel sends that draft to an OpenAI-compatible server on the staff member's own computer (`localhost` only; the page's CSP blocks anything else), so testimony never reaches a third-party AI service. The local server must allow the portal's origin in its CORS settings.
