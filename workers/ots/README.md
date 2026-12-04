# OTS scheduled Worker

`legalpuente-ots` is the zero-HTTP scheduling shell for the [evidence-commitment pipeline](../../docs/evidence-verifiability.md). It shares the production D1 database and R2 evidence bucket with the public/admin APIs. No case contents are decrypted here.

| UTC cron | Handler | Purpose |
|---|---|---|
| `0 4 * * *` | `closeBatch` | When configured, freeze open manifest revisions, close even an empty batch, sign the chained record, atomically register its digest/nonce, then submit the blinded commitment |
| `0 * * * *` | `runOtsUpgrades` | Upgrade eligible pending proofs; never submit registered digests; stop polling `attested` batches |

Logic lives in `packages/server`; this shell imports only the `./close` and `./ots` exports. The runtime smoke checks that its bundle excludes Hono, JOSE and Zod. The slot comes from the event's **scheduled UTC date**, not delivery time. A duplicate close cannot create another record for that slot.

## State and activation

**Last recorded deployment (Dec 4, 2026): deployed dark.** Both schedules and the existing D1/R2 bindings were accepted; the Worker secret list was `[]`. Production cron delivery was not observed before hosting-account access was lost. Deployment is not activation or proof of anchoring; see the [deployment record](../../docs/admin.md#deployment-record-2026-12-04).

- `OTS_CALENDARS`: exact approved HTTPS calendar bases, comma-separated; keep the Worker and admin Pages project lists aligned.
- `OTS_BATCH_SIGNING`: Worker-only JSON containing `kid` and a private Ed25519 JWK. Separate from the testimony/identity decryption keys. Custody, independent public-key retention and compromise handling require team decisions before activation.
- Without signing configuration, the close records `batch_signing_unavailable` and closes nothing. Without calendars, the hourly loop records `ots_unavailable`; the close checks signing configuration first.
- Cron has no staff actor: records are `ots_runs`, `ots_attempts` and machine attribution (`worker:legalpuente-ots`), not staff audit rows. Missing heartbeats require investigation; a missing row does not by itself identify the failure.
- A committed record interrupted before successful submission remains `registered`, with its nonce preserved. Only an authorized staff resume submits it; the hourly loop does not.

`attested` means the stored proof contains a Bitcoin attestation claim (`bitcoin_attestation_present`). No Bitcoin verification or authenticated UTC time is supplied by this Worker.

## Local checks

```sh
pnpm --filter @legalpuente/ots-worker typecheck
pnpm --filter @legalpuente/ots-worker test          # shell dispatch tests
pnpm --filter @legalpuente/ots-worker test:runtime  # local workerd/D1/R2 and intercepted fictional calendars
```

The runtime checks use disposable local storage and ephemeral fictional keys; no Cloudflare login, remote resources, real calendars or production keys are needed. Root `pnpm test` runs these after all package suites.

For deployment, migrations, deliberate activation, retention and staff recovery, follow [docs/admin.md](../../docs/admin.md#deploy). The pinned account id is not a secret; keep it and both storage bindings pointed at the existing hosting account, never a replacement personal-account database.
