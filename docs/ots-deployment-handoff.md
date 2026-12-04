# OTS deployment handoff to Matt

To: Matt · From: @SaamoCha · December 4, 2026

**Bottom line: the OTS pipeline is deployed, but was deliberately left disabled.** Take over monitoring and activation decisions using your own hosting-account access. Do not repeat completed migrations/deployments or enable secrets merely to check the installation. This handoff records the last observed state; it is not a new production inspection.

## Current state and ownership

- **Requested deployment/operations owner:** Matt; implementation contact: @SaamoCha. Please confirm acceptance using the checklist below.
- The existing hosting account is `e73218389ce199781c1676b3721ffaca` (`Matt@coinsure.io's Account`), pinned in all three Wrangler configurations.
- `samo_chat@proton.me` successfully deployed, then lost account access during follow-up; the subsequent removal email confirmed administrator removal of membership. Natural cron delivery was not observed before access was removed. This is not evidence of a runtime outage or failed deployment.
- You can continue with your own authorized login. Restoring Samo's membership is needed only if you want Samo to perform further Cloudflare work; do not share login credentials or API tokens.

## Deployed artifacts

Snapshot: **December 4, 2026, approximately 17:58–17:59 UTC**, code commit `34f5114`. Later commits updated docs and pinned the account id; they did not change runtime logic.

| Resource | Recorded deployment/state |
|---|---|
| D1 `legalpuente` | Existing database `dc7c73c5-aa26-4f71-a964-91f0aac17c73`; migrations 0005–0008 applied, no pending migrations on follow-up, both append-only triggers present |
| R2 `legalpuente-evidence` | Existing bucket, bound as `EVIDENCE` |
| Worker `legalpuente-ots` | Version `96f4e458-26eb-4aa7-b12d-a285791288c5`; production D1/R2 bound; both schedules accepted |
| Daily close | `0 4 * * *` — 04:00 UTC, empty batches included when configured |
| Proof upgrades | `0 * * * *` — hourly, pending proofs only; never submits registered digests |
| Public Pages | [Deployment a110e747](https://a110e747.legalpuente.pages.dev); production [legalpuente.pages.dev](https://legalpuente.pages.dev) returned 200 |
| Admin Pages | [Deployment 9796262f](https://9796262f.legalpuente-admin.pages.dev); production portal and OTS API redirected unauthenticated requests to Access (302) |
| Worker secrets | `[]` — no `OTS_CALENDARS` or `OTS_BATCH_SIGNING`; initial closed-batch, OTS-registration and heartbeat counts were all zero |

No case contents were read, synthetic cases submitted, signing keys configured or anchoring attempted. Authorized staff operations and automatic cron delivery were not checked in production. The [deployment record](admin.md#deployment-record-2026-12-04) retains the observations and the separate, earlier wrong-account attempt; those other-account resources are not production dependencies and need not be touched for this handoff.

## Read-only production checks

From a clean checkout of current `main`, authenticate Wrangler with your own authorized Cloudflare login. From the repository root:

```sh
export CLOUDFLARE_ACCOUNT_ID=e73218389ce199781c1676b3721ffaca
npx -y wrangler@4 whoami
npx -y wrangler@4 pages project list
npx -y wrangler@4 d1 list
npx -y wrangler@4 r2 bucket list
(cd apps/pwa && npx -y wrangler@4 d1 migrations list legalpuente --remote)
(cd workers/ots && npx -y wrangler@4 deployments list --name legalpuente-ots)
(cd workers/ots && npx -y wrangler@4 secret list)
(cd apps/admin && npx -y wrangler@4 pages secret list --project-name legalpuente-admin)
```

Confirm the account and resource ids above. Secret listing shows names, not values. If resources are missing or access is denied, stop and resolve account/role selection; **do not create replacements or change database ids**. If versions or configuration differ, inspect the intervening changes before acting; this snapshot is not permission to overwrite newer work.

While secrets remain unset, observe a **natural** hourly invocation using a metadata-only query:

```sh
(cd apps/pwa && npx -y wrangler@4 d1 execute legalpuente --remote --command \
  "SELECT at, reason, upgraded, failed, busy, stuck_registered FROM ots_runs ORDER BY at DESC LIMIT 10")
```

Expected dark reasons are `ots_unavailable` for the hourly loop and `batch_signing_unavailable` for the daily close (signing is checked first). At deployment the first hourly slot was within Cloudflare's up-to-15-minute schedule-propagation window, so it could be missed. Observe a later eligible slot; investigate Worker logs, schedule configuration and database writes if heartbeats remain absent. A remote-preview/manual invocation is not proof that the deployed schedule delivered an event. Heartbeats are pruned after a week; an old row's absence is not proof it never existed.

## Known blocker before activation

**Recommended activation gate: fix the concurrent identical-work-save manifest race.** An existing test observed revisions `[0, 1, 2]` where two identical saves should yield `[0, 1]`. A losing writer can read the case before the winner, read `MAX(revision)` after the winner commits, then append a fresh revision because the insert tests the new work bytes rather than whether its own update succeeded.

Add a deterministic regression forcing that interleaving, fix it, and rerun the full gate. A green retry of the timing-dependent test does not resolve the issue. Do not rewrite or deduplicate already closed/signed history to repair it. See [Case manifests](admin.md#case-manifests). No runtime fix is included in this documentation handoff.

The last full gate passed **296 tests**, typecheck and both builds, including four fully local workerd/D1/R2 smoke tests. A later docs-validation run exposed the race above; the focused test and full gate passed on retry, with the failure explicitly retained as a limitation. The separate admin similarity test also has a known 500 ms timing flake; do not conflate the two or change thresholds to hide either.

**Validation of this handoff:** typecheck, four offline runtime checks, both builds and local Markdown links passed. The full test run reproduced the manifest race again (`manifest.test.ts:297`), so this handoff's local full gate is **not green**. The historical 296-test pass is not a claim that the race is fixed; no code or tests were modified to make this documentation pass.

```sh
pnpm install --frozen-lockfile
pnpm typecheck && pnpm test && pnpm build
pnpm --filter @legalpuente/ots-worker test:runtime
```

Node 22+, pnpm 12 and Bun (for the brain suite) are required. Local checks need no Cloudflare login, production keys or real calendar requests. Deploy a reviewed fix only after its gates pass; current production code does not need redeploying just to complete the read-only checks.

## Deliberate activation

Leave the installation dark until the team explicitly approves activation. In addition to the race follow-up and natural heartbeat check, agree on:

1. Exact HTTPS calendar bases and who maintains the allowlist.
2. An Ed25519 signing-key custodian, secure backup, independently retained public key, and rotation/compromise records. This key signs batches; it does not decrypt testimony or identities.
3. Expected batch load versus the account's trigger, CPU and D1/subrequest limits. Deployment acceptance is not capacity validation.

After approval, follow the [activation commands](admin.md#deliberate-activation): set `OTS_CALENDARS` on the admin Pages project, redeploy admin to apply that binding, set the same list on the Worker, and set Worker-only `OTS_BATCH_SIGNING` **last**. Its format is `{"kid": "...", "jwk": <private Ed25519 JWK>}`; `pnpm batch-key:generate` creates local private/public files in gitignored `.secrets/`. Never paste private keys into chat, commits, issues or command-line arguments. Do not use testimony/identity keys for this purpose.

Setting the Worker signing secret enables the next eligible configured daily close; it does not backfill missed slots or prove external anchoring. Observe the next natural 04:00 UTC close and its stored proof, without seeding fictional cases into production.

## Monitoring and recovery

Use the Access-protected `GET /api/ots/batches` for batch states, failures and `lastRun`; it remains available while anchoring is disabled. Staff Access permission and Cloudflare deployment-account membership are separate.

| Observation | Action / honest interpretation |
|---|---|
| `registered` after activation | The D/nonce are persisted, but no accepted proof is indexed. Authorized staff resume with `POST /api/ots/batches` and `{"digest":"<existing D>"}`; this can contact calendars and is not a read-only test. Reuse the original D, batch id and nonce. |
| `pending` | A calendar proof is stored. The hourly loop upgrades eligible proofs; staff can use `POST /api/ots/batches/:id/upgrade`. A 404 calendar response is waiting, not failure. |
| `attested` / `bitcoin_attestation_present` | Stored proof contains a Bitcoin attestation **claim**. The loop stops polling it. This is not Bitcoin verification or authenticated UTC time. |
| Missing daily record or stale heartbeat | Investigate scheduling/runtime/storage failures. The upgrade loop does not close a missed slot or submit a registered D. Do not manufacture a backdated record. |

Preserve exact signed records, leaf material and private `ots/` proofs. Never regenerate a failed batch's signed bytes, replace its nonce, reset its state to force a retry, or delete database rows/proofs as a rollback. Withdrawing access, pausing jobs or changing code cannot recall commitments/proofs already disclosed. Any pause or subsequent deployment should be an explicit operational change, not part of these initial read-only checks.

## Scope and follow-up

Implemented: exact stored-ciphertext digests, private manifests, RFC 6962 tree, chained/domain-separated Ed25519 record, atomic record/D/nonce registration, blinded OTS submission, proof persistence/upgrades, staff resume and offline runtime tests. These support custody/byte-integrity claims, never factual truth or continuous custody.

Not implemented: Bitcoin verification, RFC 3161, complete proof-bundle export, independent retained checkpoints, deletion/tombstone handling and a missed-cutoff recovery policy. Phone-side changes remain out of scope. See [the design record](evidence-verifiability.md#implementation-status), [security limits](security.md#evidence-commitments-ots) and [Worker boundary](../workers/ots/README.md).

## Acceptance checklist

**Takeover while dark:**
- [ ] Matt confirms ownership of deployment/monitoring and access to the correct account/resources.
- [ ] Compare current versions, pending migrations and secret names with the snapshot; do not overwrite unexplained changes.
- [ ] Observe and record a natural hourly heartbeat with secrets still unset; a daily dark reason can be checked at the next 04:00 UTC slot.
- [ ] Assign the deterministic manifest-race fix and decide the activation gate explicitly.
- [ ] Keep OTS disabled until calendar, custody, public-key retention and capacity decisions are recorded.

**Only after approved activation:**
- [ ] Record the signing `kid`, public-key provenance and custodian arrangements without exposing the private key.
- [ ] Apply the approved secret settings in the documented order.
- [ ] Observe a natural daily close, its persisted D/nonce and proof lifecycle; record failures honestly.
- [ ] Confirm staff recovery and retention responsibilities. Do not report a verified Bitcoin timestamp from attestation presence alone.
