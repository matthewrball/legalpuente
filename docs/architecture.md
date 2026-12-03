# Architecture

```mermaid
flowchart LR
  subgraph Phone["Victim's phone (PWA)"]
    UI["Instrument flow"] --> Vault["Encrypted draft<br/>(PIN, IndexedDB)"]
    UI --> Dict["On-device Whisper<br/>(audio never leaves)"]
    UI --> Seal["Seal identity + evidence<br/>to org public key"]
  end
  Seal -->|"HTTPS: submission JSON<br/>+ sealed evidence bytes"| API["Ingestion API"]
  API --> DB[("Cases DB")]
  API --> Blob[("Sealed evidence store")]
  DB --> Admin["Admin platform:<br/>review, approve, staff fields"]
  Admin -->|"org private key<br/>(decrypt in browser)"| Seal2["Identity + evidence"]
  Admin --> Swarm["Lawyer agent swarm"]
  Library[("Public library:<br/>352 docs, SHA-256")] --> Brain["Org brain:<br/>chunks + embeddings"]
  Brain --> Swarm
  DB --> Brain
  Swarm --> File["Draft case file<br/>(DOCX/PDF, cited)"]
  Admin -->|"status + messages"| API
  API -->|"GET status<br/>(code + phrase)"| UI
```

## Data the API receives

`SubmissionSchema` in `packages/schema/src/contract.ts`:

- `instrumentId`, `instrumentVersion`, `categoryId`, `locale`, and timestamps.
- `consent`: consent item id → yes/no. Items are instrument-specific; ids are listed in the instrument files.
- `consentSignature` + `consentSignedAt`: the person types their full name on the consent page before the first question. The name, time, instrument version and exact consent answers are sealed together (`ConsentSignaturePayloadSchema`), so the signature is bound to what was agreed.
- `answers`: question id → answer (text, date, number, choice, table, or declined with a reason). Skipped questions are absent. Staff-only questions never come from the PWA; admin fills them in.
- `identity`: sealed box with the Annex D identity sheet and contact handles, or null if the person stayed anonymous.
- `evidence[]`: upload id, cipher header, SHA-256 before and after metadata removal, MIME type, size, description.
- `contactChannels`, optional `push`, `urgent`, and `statusSecret`. The API stores only an argon2id hash of the secret.

Every answer key is `<instrument>.<section>.<number>` (for example `general.D.1`), so a lawyer can open the source PDF at that exact question. `ref` holds the printed numbering.

## Instruments

| Id | Source PDF | Respondent questions | Route code |
|---|---|---|---|
| general | PDF5 Violaciones a DDHH | ~43 | GEN |
| persecution | PDF4 Persecución | ~40 | PER |
| displacement | PDF2 Desplazamiento forzado | ~47 | DES |
| gender | PDF3 Violencia de género | ~42 | VBG |
| confiscation | PDF6 Confiscación | ~42 | CNF |
| environmental | PDF1 Derechos ambientales | ~48 | AMB |
| desca | PDF7 DESC | ~49 | DSC |

Detention, disappearance and torture route to `general` until the dedicated instrument arrives. See [instruments.md](instruments.md).
