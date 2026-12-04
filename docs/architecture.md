# Architecture

```mermaid
flowchart LR
  subgraph Phone["Victim's phone (PWA)"]
    UI["Instrument flow"] --> Vault["Encrypted draft<br/>(PIN, IndexedDB)"]
    UI --> Dict["On-device Whisper<br/>(audio never leaves)"]
    UI --> Seal["Seal on the phone:<br/>testimony + evidence → testimony key<br/>signature + identity → identity key"]
  end
  Seal -->|"HTTPS: sealed boxes only<br/>+ sealed evidence bytes"| API["Ingestion API<br/>(cannot read any of it)"]
  API --> DB[("Cases DB")]
  API --> Blob[("Sealed evidence store")]
  DB --> Admin["Admin platform:<br/>review, approve, staff fields"]
  Admin -->|"testimony key, in the browser<br/>identity key: fewest people"| Seal2["Testimony, evidence,<br/>signature, identity"]
  Admin --> Swarm["Lawyer agent swarm"]
  Library[("Public library:<br/>352 docs, SHA-256")] --> Brain["Org brain:<br/>chunks + embeddings"]
  Brain --> Swarm
  DB --> Brain
  Swarm --> File["Draft case file<br/>(DOCX/PDF, cited)"]
  UI -->|"add to a sent case<br/>(confirmation number)"| API
```

## Data the API receives

The server stores sealed boxes it cannot open. `SubmissionSchema` in `packages/schema/src/contract.ts` is `.strict()`, so an extra plaintext field is rejected rather than stored.

| Field | In the clear? | Why |
|---|---|---|
| `clientSubmissionId`, `submittedAt`, `schemaVersion` | Yes | Idempotency and ordering |
| `testimony` | No, sealed to the **testimony** key | Instrument, category, consent answers, every answer, urgency, contact preferences, and evidence metadata (descriptions, hashes, decryption headers) |
| `consentSignature` | No, sealed to the **identity** key | The typed name, time, instrument version and exact consent answers, sealed together so the signature is bound to what was agreed |
| `identity` | No, sealed to the **identity** key (or null) | Annex D identity sheet and contact handles |
| `evidenceUploadIds` | Yes | Links the sealed blobs from `POST /v1/evidence` so they are kept |
| `confirmationNumber` | Sent over TLS | New case: made on the phone (80 random bits) and shown once; addition: the original's, which authorizes it. Stored only as a SHA-256. Nothing can be read back with it |

An addition (`POST /v1/additions`) is the same sealed submission, stored as a new case whose `appends_to` names the original.

Consequences: the server cannot sort by urgency, filter by violation type, or alert staff about an urgent case. The admin app decrypts the queue in the browser with the testimony key and sorts there. Reviewers and the AI pipeline hold only the testimony key; names and contacts need the identity key.

Every answer key is `<instrument>.<section>.<number>` (for example `general.D.1`), so a lawyer can open the source PDF at that exact question. `ref` holds the printed numbering.

## Evidence commitments and OTS

The OTS pipeline is deployed but was **not activated** at the last recorded production check (Dec 4, 2026). Intake and changed sealed-work saves register private, append-only manifests over exact stored ciphertext bytes. They do not contact calendars or change the phone contract.

```mermaid
flowchart LR
  Intake["Intake + sealed-work saves"] --> Manifests[("D1: case manifests")]
  Manifests --> Close["Configured 04:00 UTC close<br/>tree + chained record + Ed25519 signature"]
  Close --> Commit[("One D1 transaction:<br/>leaf order + R + signature + D + nonce")]
  Commit --> Submit["OTS adapter<br/>SHA-256(D || nonce)"]
  Submit --> Calendars["Approved calendars"]
  Calendars -->|"proof responses"| Store["Server: preserve/merge proofs"]
  Store --> Proofs[("R2: private .ots proofs")]
  Upgrade["Hourly upgrade loop<br/>pending only"] --> Calendars
```

| Boundary | Implementation |
|---|---|
| Stored-byte digests, canonical manifests and RFC 6962 tree | `packages/server/src/batch.ts` |
| Daily close, empty batches, chained record, signature and atomic registration | `packages/server/src/close.ts` |
| Blinded transport and structural proof inspection, no storage or signing | `packages/ots` |
| D1/R2 proof lifecycle, failures, heartbeat and Access-protected staff endpoints | `packages/server/src/ots.ts` |
| Zero-HTTP cron dispatch, sharing the existing database/bucket | `workers/ots` |
| Manifest and batch record types/constants | `packages/schema/src/manifest.ts`, `batch.ts` |

`D = SHA-256(R || signature)` covers the exact canonical record and raw 64-byte signature. The Worker submits only its blinded derivative, never manifests or individual object digests. A failed close transaction leaves no closed batch; an interruption after commit leaves a resumable registered D/nonce. The hourly loop never submits it on its own.

The batch-signing key is separate from the two case-decryption keys. `attested` / `bitcoin_attestation_present` reports only a claim in stored proof bytes, not Bitcoin verification or factual truth. RFC 3161, full proof-bundle export, independent checkpoints and deletion/tombstone handling are not implemented; the fuller proposal is not a claim of shipped functionality.

See [design and current implementation status](evidence-verifiability.md), [security limits](security.md#evidence-commitments-ots), and [activation, monitoring and recovery](admin.md#opentimestamps).

## Instruments

| Id | Source PDF | Respondent questions | Route code |
|---|---|---|---|
| general | PDF5 Violaciones a DDHH | 43 | GEN |
| detention | 00 Cuestionario prisión arbitraria (detención arbitraria y tortura) | 106 | DET |
| persecution | PDF4 Persecución | 36 | PER |
| displacement | PDF2 Desplazamiento forzado | 47 | DES |
| gender | PDF3 Violencia de género | 42 | VBG |
| confiscation | PDF6 Confiscación | 42 | CNF |
| environmental | PDF1 Derechos ambientales | 48 | AMB |
| desca | PDF7 DESC | 50 | DSC |

"Detención, desaparición o tortura" routes to `detention`; "No estoy seguro(a)" routes to `general`. See [instruments.md](instruments.md).
