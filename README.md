# LegalPuente

A progressive web app for documenting serious human rights violations by the Nicaraguan state. It is built for victims, relatives and witnesses, and runs on their own phones. The app turns the partner organization's professional interview instruments into a calm, one-question-at-a-time flow. It encrypts what identifies the person on the device and hands the organization a structured record that a lawyer can trace, answer by answer, back to the instrument.

It is part of a wider accountability system: an admin backend reviews and approves cases, and AI agents grounded in a public documentary library (≈352 documents, 2018–2026) help lawyers draft case files for international mechanisms.

> **Status (Dec 4, 2026):** live and accepting submissions. Production sealing keys were generated on Dec 4; private decryption keys stay with the key holders, never in the repo. The OTS pipeline is deployed but was left disabled; see [Evidence commitments](#evidence-commitments-opentimestamps).

## What's in the repo

| Path | What it is | Owner |
|---|---|---|
| `apps/pwa` | The PWA: Vite + React + TypeScript, installable, works offline. `functions/v1` mounts the ingestion API on the same origin | PWA team |
| `apps/admin` | Staff portal: opens sealed cases in the browser, queue, case review, decisions, additions linked to their case, draft case file. `functions/api` mounts the admin API | Admin team |
| `packages/server` | Ingestion/admin APIs (Hono, Pages Functions, D1, R2), ciphertext manifests, signed daily batches and OTS persistence. Cannot decrypt cases | Backend team |
| `packages/schema` | The 8 instruments as typed data (ES/EN), API contract (zod), sealed-box encryption, flow helpers, and manifest/batch record contracts | Shared; changes need review from both teams |
| `packages/ots` | Stateless OpenTimestamps adapter: blinded batch-digest submission, proof upgrades and structural inspection; no Bitcoin verification | @SaamoCha |
| `workers/ots` | Scheduled `legalpuente-ots` Worker: 04:00 UTC daily close and hourly proof upgrades, no HTTP handler | @SaamoCha |
| `services/brain` | Organization brain: local hybrid search (BM25 + multilingual vectors) over the public documentary library, served on `127.0.0.1` for the portal. See [docs/brain.md](docs/brain.md) | Brain team |
| `services/oi-kit-gateway` | The portal's way to the local model: goose's Open Intelligence Kit ([oi-kit](https://goose-docs.ai/docs/oi-kit/)) provider in front of the model server on this computer, served on `127.0.0.1:8300` (`pnpm oi-kit`). See [docs/brain.md](docs/brain.md) | Brain team |
| `packages/ui` | Design tokens, CSS primitives and icons shared by the PWA and the portal | PWA team |
| `docs/api/openapi.yaml` | The ingestion API contract | Backend team |
| `docs/` | Roadmap, architecture, security model, instrument notes | Everyone |
| `scripts/generate-org-keys.mjs` | Generates the two organization key pairs: testimony (answers, evidence) and identity (consent signatures, identity sheets) | Admin team |
| `scripts/generate-batch-signing-key.mjs` | Generates a separate Ed25519 batch-signing key and public key; private material stays in gitignored `.secrets/` | Backend team |

See [docs/ROADMAP.md](docs/ROADMAP.md), [docs/admin.md](docs/admin.md) for the portal and API, and [docs/brain.md](docs/brain.md) for the library search.

## Quick start

Requires Node ≥ 22 and pnpm 12 (`corepack enable` picks the pinned version).

```sh
pnpm install
pnpm dev            # PWA at http://localhost:5173, also on your LAN
pnpm test           # package suites, then offline OTS workerd/D1/R2 smoke tests
pnpm typecheck
pnpm build
```

The full test suite also requires Bun for `services/brain`. The OTS runtime smoke is fully local and requires no Cloudflare login.

**Live:** https://legalpuente.pages.dev (PWA) and https://legalpuente-admin.pages.dev (staff portal, behind Cloudflare Access). Install the PWA from the browser menu with "Add to Home Screen".

**Testing on a phone:** service workers and the microphone need HTTPS, so a LAN IP only gives you a partial test. Use the live site, or run a tunnel such as `cloudflared tunnel --url http://localhost:5173`. To deploy, run `pnpm --filter @legalpuente/pwa run deploy`, which needs access to the Cloudflare account. Per-PR preview URLs require connecting this repo under Cloudflare Pages → legalpuente → Settings → Builds.

**Local API:** `pnpm dev` proxies `/v1` to a local API on port 8788 (`LP_API_PORT` to change): `cd apps/pwa && pnpm build && npx -y wrangler@4 pages dev dist --port 8788 --persist-to ../../.wrangler/state`. To keep local test data readable with the development keys, start the dev server with `VITE_ORG_KEYS="$(cat .secrets/dev-keys/org-keys.dev.json)"`. Production builds use `apps/pwa/.env.production` (`VITE_API_URL=/`).

## The flow

```mermaid
flowchart LR
  pick["¿Qué le pasó?<br/>8 plain-language choices"] --> intro["Intro + optional PIN<br/>(encrypted draft)"]
  intro --> consent["Consent<br/>(per-instrument)"] --> urgent["Safety check"]
  urgent --> sections["Instrument sections<br/>one question per screen"]
  sections --> identity["Identity sheet<br/>(optional, sealed)"] --> contact["How to hear back"]
  contact --> evidence["Evidence<br/>(metadata stripped, hashed, sealed)"] --> review["Review"]
  review --> finish["Send"] --> receipt["Private code + case reference<br/>(shown once)"]
  receipt -.-> add["Add information to the case<br/>(append-only)"]
```

## Evidence commitments (OpenTimestamps)

The backend registers digests of the **exact stored ciphertext bytes** in append-only case manifests at intake and on changed sealed-work saves. This is a custody claim, not a truth claim; the phone protocol does not change.

When explicitly enabled, the daily close at **04:00 UTC** freezes open manifest revisions in registration order, including an empty batch when there are no revisions. It signs a chained batch record `R` with a separate Ed25519 key, computes `D = SHA-256(R || signature)`, and submits only the blinded commitment `SHA-256(D || nonce)` to approved OTS calendars. The nonce and signed record commit atomically before network access. Pending proofs are upgraded hourly; failed submissions wait for staff resume with the same nonce.

**Last recorded production state (Dec 4): deployed, not activated.** Migrations 0005–0008, the Worker and both APIs were deployed; no Worker OTS secrets were set. Activation requires an approved calendar list and signing-key custody arrangements. Natural production cron delivery was not observed before hosting-account access was lost; see the [deployment record](docs/admin.md#deployment-record-2026-12-04).

`attested` means the stored proof contains a Bitcoin attestation **claim** (`bitcoin_attestation_present`), not a verified timestamp. Bitcoin verification, RFC 3161, complete proof-bundle export and deletion/tombstone handling are not implemented. A closed or signed batch alone is not an external timestamp.

```sh
pnpm --filter @legalpuente/ots-worker test:runtime  # fictional, intercepted calendars; no real anchoring
```

See the [construction and implementation status](docs/evidence-verifiability.md), [operator guide](docs/admin.md#opentimestamps), [adapter API](packages/ots/README.md), [Worker boundary](workers/ots/README.md) and [security limits](docs/security.md#evidence-commitments-ots).

**Deployment takeover:** [OTS handoff to Matt](docs/ots-deployment-handoff.md) — deployed artifact ids, read-only checks, known race, activation gates and acceptance checklist. Matt can continue with his own account access; restoring the previous collaborator's membership is optional.

## Ground rules

- Use fictional data in local development and tests; never copy production keys into test tooling.
- `packages/schema` is the contract. Never rename a question id or choice value once shipped, because they are stored in submissions. Bump the instrument `version` on any change.
- Never commit `.secrets/` or any private key.
- Spanish is the source language. Every string ships in ES and EN.
- No third-party analytics, trackers or fonts from CDNs.

See [CONTRIBUTING.md](CONTRIBUTING.md).

## License

MIT
