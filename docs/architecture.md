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
  Admin -->|"status + messages"| API
  API -->|"GET status<br/>(code + phrase)"| UI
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
| `push` | Yes, only if the person opted in | The server cannot send a notification without it |
| `statusSecret` | Sent once over TLS | Stored only as a slow salted hash (PBKDF2-SHA256 in `packages/server`) |

Consequences: the server cannot sort by urgency, filter by violation type, or alert staff about an urgent case. The admin app decrypts the queue in the browser with the testimony key and sorts there. Reviewers and the AI pipeline hold only the testimony key; names and contacts need the identity key.

Every answer key is `<instrument>.<section>.<number>` (for example `general.D.1`), so a lawyer can open the source PDF at that exact question. `ref` holds the printed numbering.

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
