# Order of operations

Three workstreams run in parallel against one contract: `packages/schema` plus `docs/api/openapi.yaml`. The PWA does not block on the backend, because demo mode lets it run end to end on a phone today. The backend does not block on the PWA, because the contract fixes what it receives.

## Current ownership

| Area | Owner | Scope |
|---|---|---|
| Evidence commitments / OpenTimestamps | @SaamoCha | Ciphertext manifests, RFC 6962 batch tree, chained Ed25519 records, atomic D/nonce registration, 04:00 UTC close and hourly proof upgrades. Adapter in `packages/ots`, logic in `packages/server`, scheduled shell in `workers/ots`. Deployed dark on Dec 4; activation and production cron observation remain pending. Bitcoin verification and full proof-bundle export are not implemented. |

### OTS handoff (Dec 4)

The deployment/operations [handoff for Matt](ots-deployment-handoff.md) is prepared, with an acceptance checklist; @SaamoCha remains the implementation contact. Matt can continue using his own hosting-account access; restoring Samo's removed membership is optional for further collaboration.

- **Implemented and deployed:** migrations 0005–0008, intake/work-save manifest hooks, the signed daily-close pipeline (empty batches included), OTS proof storage and Access-protected operations. The Worker has no HTTP handler; only blinded batch commitments go to calendars when enabled.
- **Checked locally:** fictional-data adapter/server tests and local workerd/D1/R2 smoke tests, including crash rollback, preserved nonces on resume, key rotation, redirect rejection and synthetic attestation presence. These checks do not establish Bitcoin anchoring or automatic production cron delivery.
- **Activated (Dec 4, ~19:10 UTC):** Matt took over operations, observed a natural hourly heartbeat while dark, approved four calendars, holds the signing key `lp-batch-20261204-55b4fd44` (public key at `legalpuente.pages.dev/keys/batch-signing/`) and set the secrets in the documented order. The first daily close is 04:00 UTC on Dec 5; see the [deployment record](admin.md#deployment-record-2026-12-04).
- **Separate work:** independent checkpoints, complete proof-bundle export, retention/tombstones and missed-cutoff response. The concurrent identical-work-save revision race is fixed ([Case manifests](admin.md#case-manifests)). RFC 3161, Bitcoin verification and phone changes remain outside the current implementation scope.

The [operator guide and deployment record](admin.md#opentimestamps) are the source for operational status; the [design record](evidence-verifiability.md) distinguishes implemented OTS support from the fuller original proposal.

```mermaid
flowchart TB
  subgraph PWA["PWA team (apps/pwa)"]
    P1["1. Phone test on Cloudflare preview"] --> P2["2. Walk all 7 instruments,<br/>fix copy + design"]
    P2 --> P3["3. Point at real API<br/>(VITE_API_URL)"]
  end
  subgraph API["Backend team (services/api)"]
    B1["1. Ingestion API per openapi.yaml"] --> B2["2. Storage: Postgres + object store<br/>for sealed evidence"]
    B2 --> B3["3. Confirmation numbers +<br/>additions to a sent case"]
  end
  subgraph ADMIN["Admin + brain (apps/admin, services/brain)"]
    A1["1. Review queue, decrypt identity,<br/>staff-only fields, approve"] --> A2["2. Library ingestion + cited Q&A"]
    A2 --> A3["3. Lawyer agent swarm →<br/>draft case file (DOCX/PDF)"]
  end
  B1 --> P3
  B3 --> A1
```

## Hackathon (Thu Dec 3 – Fri Dec 4)

| When | PWA team | Backend team | Admin / brain |
|---|---|---|---|
| Thu, first block | Deploy the Cloudflare Pages preview. Install on phones. Walk one instrument end to end. | Pick the stack. Scaffold `services/api` and implement `POST /v1/submissions` against the zod schema. | Get the library catalogue JSON and 10–20 priority PDFs (GHREN, IACHR precautionary measures). |
| Thu, second block | Walk all 7 instruments. Fix wording, branching and the layout of long tables. Test dictation on a real Android phone and an iPhone. | Evidence upload, argon2id secret hash, `GET /v1/cases/{code}/status`. | Review queue: list, view, decrypt the identity sheet in the browser, status transitions, staff fields. |
| Thu, night | Point the PWA at the deployed API. Test offline, PIN lock and quick exit. | Deploy. Smoke test from the PWA. | Ingest, chunk with page refs, embed, and answer questions with citations. |
| Fri, morning | Polish, accessibility pass, demo script with a fictional case. | Messages to submitters, rate limits, audit log. | Agents: chronology → evidence matrix → legal categories → gaps → draft file labeled "borrador para revisión de abogado". |
| Fri, demo | Phone: submit a fictional case, then add information to it with its confirmation number. | Live. | Approve it, generate the draft file, see the addition linked to the case. |

**Status, Thu evening:** the ingestion API (`packages/server`, Pages Functions + D1) is live on the PWA's origin; the PWA submits to it in test phase. The staff portal (`apps/admin`) covers the review queue, case view, staff fields, decisions, identity reveal, evidence, related-case finder and grouping, and a draft case file with optional local-model drafting. Evidence storage (R2) and Cloudflare Access for the portal are configured. The organization brain searches the 324-file public library locally and grounds library answers and draft case files in cited passages ([brain.md](brain.md)). Operations: [admin.md](admin.md).

**Change for the demo (Dec 3):** the in-app status check, its secret phrase, push notifications and staff messages to the person are gone. After sending, the person gets a confirmation number, shown once; with it they can add information to their case (never read, change or delete it). Staff see additions linked to the original case. To ask about their case, the person writes to the team.

The demo flow follows the brief. A person submits a fictional complaint on the phone. Staff approve it in admin. A source-grounded question returns citations. The system builds a timeline and an evidence matrix, with at least one explicit evidence gap. It exports a preliminary case file. The person adds information to the case with the confirmation number, and staff see it linked.

## After the hackathon

1. Validate the encoded instruments with their authors: wording, and staff vs respondent fields.
2. Independent security assessment and DPIA, before any real data (see docs/security.md).
3. Decide where the AI pipeline runs with the testimony key (today: a model on the staff member's own computer), and who holds the identity key.
4. Translations: Miskito, Mayangna, Creole English.
5. Evaluate HURIDOCS Uwazi as the admin and case store before building more custom infrastructure (concept note, ref 12).
6. OTS pipeline is implemented and deployed dark: activate only after the OTS handoff prerequisites above. It submits blinded signed-batch commitments, never individual submission hashes. Full verification/checkpoint/disclosure work remains separate; Nostr is only for public reports.
7. Future work: evaluate TLSNotary or similar tools alongside archiving to preserve verifiable records of public web content while sources remain accessible, before widespread website shutdowns make collection impossible.
