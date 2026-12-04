# Threat model

Status: initial proposal, not a security assessment. Fictional data only.
Scope: evidence integrity and verifiable registration records only; no backend implementation decisions.

**Implementation note (Dec 4, 2026):** the ciphertext-manifest, signed daily-batch and OTS pipeline is implemented and deployed dark. The scheme below describes the fuller verification goal, not capabilities already available to a reviewer: RFC 3161, independent Bitcoin verification, complete proof-bundle export and tombstone handling are not implemented. See the [implementation status](evidence-verifiability.md#implementation-status) and [deployment record](admin.md#deployment-record-2026-12-04). Attestation presence is a claim, never a verified timestamp.

## Verification goal

The goal is for a reviewer, given the necessary proof material and independently trusted keys, to check that a sealed object matches the bytes committed to by a manifest included in a custodian-signed, externally timestamped batch record. This would support byte integrity, custodian attribution and an external existence bound. It would not establish who created the evidence, whether its contents are true, or continuous custody. The current application does not perform that complete verification.

The ultimate audience is a court. Authenticity is a central concern in the Berkeley Protocol's guidance on digital open-source evidence. Cryptographic verification can support authentication, but does not by itself establish admissibility, which depends on the applicable legal rules.

## Adversaries and challenges

1. **The state or opposing counsel:** alleges that the NGO fabricated evidence after the fact, altered it, or backdated its records. The record must support scrutiny of these claims, not merely internal verification.
2. **An insider or coerced employee:** has access to the testimony decryption key and can seek to alter, delete or insert evidence in the organization's records. Possession of that key does not itself grant signing authority, but exposes plaintext and enables creation of altered copies.
3. **A hosting provider or backend administrator:** discards submissions, rolls back the database, or replays an older state. Individually valid signatures do not establish that a collection is complete or current.
4. **An attacker who later obtains the signing key:** forges records purporting to be older than the compromise. A valid signature alone does not prove when a record was signed.
5. **A state exploiting verifiability against submitters:** compares files seized from phones, or documents the state itself issued, against public hashes to identify submissions and potentially their submitters; correlates precise timestamps with network surveillance; or finds evidence receipts on a seized phone. Verification artifacts can become identifying evidence themselves.

## Proposed verification scheme

See [Evidence verifiability proposal](evidence-verifiability.md) for the construction and protocol.

- Hash sealed objects with SHA-256 and bind their IDs, roles and lengths in canonical case manifests.
- Include manifests in a daily RFC 6962-style Merkle tree, without padding.
- Sign the chained batch record with Ed25519, then timestamp a digest covering the record and signature using RFC 3161 and OpenTimestamps.
- Verify object membership, the custodian signature and external time bounds using independently trusted keys and timestamp validation material.
- Keep individual object hashes and manifests private; submit only batch-level commitments to timestamp services. No phone changes are required.

Fabrication or omission before registration is not detected. A public key supplied alongside a file is not, by itself, trustworthy.

## Threats and limits

| Threat | Protection or limitation |
|---|---|
| File modification, substitution or truncation | Digest verification fails against the manifest included in the anchored batch. |
| Manifest alteration or evidence ID substitution | The manifest no longer matches its inclusion proof against the anchored root. |
| Replacement of both file and manifest | A new signed batch cannot reuse an earlier valid external timestamp for different content, assuming secure hashes and trustworthy timestamp verification. |
| Compromised or dishonest signer | Can register false evidence. External timestamps constrain existence of the signed commitments, not truth or honesty. |
| Deletion, rollback or replay of an older valid record | Chains reveal inconsistency relative to independently retained checkpoints, but do not alone guarantee availability, completeness, freshness or a unique history. |
| Verifiability used to identify submitters | Randomized ciphertext hashing and private manifests reduce plaintext matching; exact ciphertext, disclosed proofs and device artifacts can still enable correlation. |

## Open decisions

- Who acts as the evidence custodian, and how do reviewers trust, rotate and revoke signing keys?
- Which calendar allowlist and future verification policies are acceptable? The implemented cutoff is fixed at 04:00 UTC daily, including empty batches; response to missed cutoffs remains open. RFC 3161 authority selection is outside the current scope.
- Who independently retains checkpoints and proofs, and how are verification artifacts retained and disclosed? Manifest fields, object roles, intake/work-save registration and leaf ordering are now implemented; see the design record for the contracts and remaining test-vector work.

Narrowing this proposal does not remove the real-data safeguards in [security.md](security.md).
