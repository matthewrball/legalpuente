# Evidence verifiability: design and implementation status

Initial proposal: December 3, 2026 · @Matseoi · implementation status updated December 4, 2026

Status: the OTS pipeline is implemented and **deployed dark**, not activated at the last recorded production check. [Implementation status](#implementation-status) and the [deployment record](admin.md#deployment-record-2026-12-04) describe what exists and what was observed. The fuller original construction/protocol below includes unimplemented RFC 3161, verification and deletion work; it is not a claim of shipped functionality or a security assessment. Use fictional data in development and tests.

## Summary

The implemented path hashes each sealed object's exact stored bytes and registers the digests in a case manifest at intake and on changed sealed-work saves. When explicitly enabled, the 04:00 UTC daily close combines open revisions into a Merkle tree, signs the chained batch record and submits a blinded digest covering the record and signature to OpenTimestamps (OTS) calendars; pending proofs are upgraded hourly. Empty batches close too. The deployed Worker was left without calendar/signing secrets, so no daily batches were closed or commitments submitted at the recorded deployment check.

The original fuller proposal also describes RFC 3161 timestamps and independent verification of both timestamp paths. Neither RFC 3161 nor Bitcoin verification is implemented or part of the current work; full proof-bundle export and deletion/tombstones are also absent. Their descriptions below are design context, not an operational feature list.

The phone and its encryption protocol do not change. Only a batch-level 32-byte commitment, or a client-blinded derivative of it, is submitted to timestamp services; objects, individual object hashes, manifests and batch records stay private. Requests also expose service-level metadata such as source address and request time.

The proposed verification goal, given an object, its complete proof bundle and independently trusted keys, is to establish that:

1. The presented ciphertext matches the bytes committed to by a batch record.
2. The record bears a valid signature under an independently trusted LegalPuente custodian key.
3. The signed record existed no later than an external time bound, subject to the timestamp mechanism's trust assumptions.

This is not proof of continuous custody, uninterrupted storage, authorship, capture time or factual truth. It does not independently prove that LegalPuente possessed the complete object at the timestamped time: a commitment can be made from a digest alone. Its intended courtroom use is to support authentication, not to guarantee admissibility.

## Threat model

The five adversaries are described in [threat-model.md](threat-model.md). Their consequences for this proposal are:

| Adversary | Attempt | Protection and remaining limit |
|---|---|---|
| Opposing party or the state | Claim that evidence was altered, fabricated later or backdated | Object hashes, inclusion proofs and external timestamps support byte integrity and an existence bound. Fabrication before registration remains possible. |
| Insider or coerced employee holding the testimony decryption key | Alter, swap, insert or backdate evidence | Altered ciphertext cannot match an already anchored commitment. Newly registered objects require a new commitment. Decryption authority does not itself grant signing authority; pre-registration fabrication and omission remain possible. |
| Host or database operator | Roll back, discard or reorder records, or present different histories | Chained records expose inconsistency relative to independently retained checkpoints. They do not alone detect withheld suffixes, forks or missing stored objects. |
| Attacker who later steals the signing key | Forge records purporting to predate the compromise | Timestamping the signature prevents a newly forged signed record from obtaining a genuinely earlier external bound, assuming the timestamp mechanism remains trustworthy. Self-declared dates are not authenticated time. |
| State targeting submitters | Match known files, correlate timestamps, or discover receipts on seized phones | Hash randomized ciphertext rather than plaintext; disclose only batch commitments externally on a fixed schedule. Possession of exact ciphertext, decryption keys or disclosed proofs can still enable correlation. |

## Construction

The table preserves the original full construction, including its dual-timestamp target. Only the OTS path is implemented; see [Implementation status](#implementation-status) for the narrower shipped scope.

Let `H` be SHA-256 and `||` byte concatenation. Hashes in records use lowercase hexadecimal. Structured records use RFC 8785 JSON Canonicalization Scheme (JCS), encoded as UTF-8; integer fields must be non-negative safe integers. Preserve the exact canonical bytes used for hashing and signing.

| Step | Definition | Purpose |
|---|---|---|
| Object digest | `h = H(o)`, where `o` is the exact stored byte sequence of one sealed object | Commits to stored ciphertext, not a later JSON reserialization or a plaintext file. |
| Case manifest | `M`: canonical record containing protocol version, opaque case ID, and an ordered list of `(objectId, role, byteLength, sha256)` | Binds the registered objects and their roles to one case. Object IDs are unique within the manifest; list order is preserved. |
| Case leaf | `L = H(0x00 \|\| M)` | Separates leaf hashing from internal-node hashing. |
| Batch tree | RFC 6962 section 2.1: internal nodes are `H(0x01 \|\| left \|\| right)`; no padding; an empty tree has root `H(empty)` | Supports individual case inclusion proofs with logarithmic hash-path size. |
| Batch record | `R`: canonical record containing protocol version, log ID, signing key ID, batch number, scheduled UTC slot, leaf count, root, and previous batch digest `D` (null for genesis) | Binds the tree to its log and predecessor. Batch numbers advance by one and leaf order is fixed at closure. The slot is a custodian claim, not an independently proven intake time. |
| Signature | `s = Ed25519.Sign(sk, UTF8("legalpuente/batch/v1") \|\| 0x00 \|\| R)` | Attributes the batch record to the custodian key and separates this signature from other protocol uses. |
| Stamp digest | `D = H(R \|\| s)`, using the raw 64-byte Ed25519 signature | Commits to the record and the signature together. |
| External timestamps | RFC 3161 token over `D`, plus a completed OTS proof starting from `D` | Supplies external existence bounds with different trust assumptions. |

Use `D` as the SHA-256 message imprint in RFC 3161. For OTS, use an interface accepting a precomputed digest and preserve any client-side blinding operations in the proof. Do not accidentally treat `D` as a file and silently add another hash layer without recording that derivation.

An inclusion proof identifies both the leaf index and tree size. A case manifest proves membership of its listed objects, not that every submitted object was registered. Corrections or additions create a new manifest revision in a later batch; they never replace an anchored manifest.

## Protocol

This is the fuller proposed protocol. RFC 3161 validation, full proof-bundle verification/export and deletion/tombstone handling are not implemented. The operational OTS-only path, activation prerequisites and recovery steps are in [admin.md](admin.md#opentimestamps).

### Register

Hash the exact sealed bytes selected for storage. Register the manifest with the case. Do not treat a client-provided hash as proof that the complete object was received. Retain transformed or re-encrypted objects as distinct artifacts with new digests; a declared relationship to an earlier artifact is a claim, not proof of that transformation.

### Close a batch

At a fixed daily cutoff, close the batch, including an empty batch when there are no cases. Freeze leaf order, build the tree, sign `R`, and request both timestamp mechanisms over `D`. Retain the signed record and all data needed to construct inclusion proofs.

Validate RFC 3161 responses, including the imprint, request nonce, TSA signature, certificate chain, policy and applicable certificate status. Archive the token and supporting validation material. Its time bound must account for the TSA's stated accuracy or policy; it is not simply an exact reading of `genTime`.

OTS initially returns a pending proof. Retry upgrades until a Bitcoin anchoring path is available, then archive the completed proof. Completion commonly takes hours but has no guaranteed deadline. Completed verification does not require trusting a calendar signing key, but does rely on hash security and the relevant Bitcoin assumptions. A block timestamp is not a precise UTC receipt time.

Keep the two timestamp results separate. An RFC 3161 result can be available while OTS is pending; do not report dual verification until both verify. Retain failures and delays rather than presenting a scheduled cutoff as a successful external timestamp.

### Verify

A proof bundle contains the case manifest, leaf index and tree size, Merkle inclusion path, batch record, custodian signature, RFC 3161 token with validation material, and completed OTS proof. The verifier obtains the custodian public key and TSA trust anchors independently, not merely from the bundle.

Recompute the object's digest and length, check its manifest entry, derive the leaf and root, and compare the root and leaf count with `R`. Verify the signature and both timestamp paths to `D`. Report each external bound and its assumptions separately; do not combine them into an unsupported exact time.

For a history claim, also verify the predecessor records against an independently retained checkpoint. A single-object inclusion proof does not establish completeness, freshness or a unique log history.

### Remove

Delete sealed objects and manifests according to the retention policy, including applicable copies and backups. Retain the leaf hashes and necessary tree material or precomputed paths so other cases' proofs remain usable. Register a tombstone referring to the prior leaf and batch in a subsequent batch.

A tombstone proves that a deletion statement was registered, not that all copies were destroyed. Destroying a manifest can also make its own case unverifiable unless an authorized recipient retained a proof bundle. Previously disclosed proofs and external commitments cannot be recalled.

## Limits and privacy

- Fabrication or editing before registration is not detected. Without an externally retained intake commitment, an omitted submission may never become detectable.
- Daily closure bounds the normal registration delay only when the protocol is followed. It does not guarantee a maximum one-day deletion or omission window against a malicious operator.
- A valid chain can be replayed as an old state. Independently retained heads provide a comparison point; detecting forks requires comparing views or a witness mechanism.
- A compromised signer can register false cases. Timestamps constrain when the signed commitments existed, not whether the signer was honest or whether compromise had already occurred.
- The registered objects are ciphertext. Linking a disclosed plaintext to a registered object requires decryption and a verifiable linkage or a custodian's certification; a matching plaintext hash alone is insufficient.
- Randomized encryption prevents a party holding only a candidate plaintext from directly reproducing the ciphertext hash, assuming secure encryption, fresh randomness and no relevant key compromise. It does not protect against matching the exact ciphertext or information learned from disclosed proofs.
- Fixed-schedule batch commitments do not directly expose case volume or individual submission times to timestamp services. Source addresses, retries, outages and later proof disclosures remain observable. Keep individual hashes, manifests and tree sizes private unless disclosure is authorized.
- Hashing does not erase information or make a record anonymous. Treat proof bundles and deletion references as potentially identifying records. This proposal adds no phone-side receipt; existing device artifacts can still expose use of the app.

## Open decisions

1. Who holds the custodian signing key, how reviewers establish trust in it, and how rotation, revocation and compromise history are recorded.
2. The batch interval is now fixed in code (one batch per UTC calendar date, closing at 04:00 UTC); the operational response to missed cutoffs is still open — a revision landing after a close's read closes the next day, and a shorter interval would reduce that normal delay but can expose finer registration timing when proofs are disclosed.
3. Which RFC 3161 authorities, accuracy policies and validation material would be acceptable under the original fuller proposal. This selection is outside the current OTS implementation scope; legal advisers would need to assess the evidentiary requirements before any future adoption.
4. Exact manifest field schemas, object roles, revision links and leaf ordering, with cross-implementation test vectors for canonicalization and proofs. The schemas, roles (`evidence`, `testimony`, `consent`, `identity`, `work`), append-only revision links and leaf ordering (evidence by `objectId` ascending, then the sealed columns) are now fixed in code, tested against the RFC 8785 sample vectors and by literal recomputation; cross-implementation test vectors for canonicalization and proofs do not exist yet.
5. Who independently retains checkpoints, how proof bundles survive loss of the primary host, and how retention and disclosure policies apply to verification artifacts.

## Next phases

These are design possibilities, not scheduled or implemented features. In particular, phone-side changes remain outside the current work.

- **Phone commitments:** register a versioned, domain-separated salted commitment to each plaintext evidence file inside the sealed submission. An authorized party first decrypts and discloses the commitment opening; subsequent verifiers can check the disclosed file without receiving a decryption key. The opening enables matching by anyone who receives it, and does not alone prove that the file decrypts from a particular ciphertext object. Single-file disclosure also requires suitable proof granularity.
- **Witness cosigning:** witnesses retain and compare batch heads and enforce a consistent sequence. This can expose forks or withheld history; cosignatures alone do not guarantee object availability.
- **Anchored audit history:** include a hash-chained audit-log head in each batch. This makes recorded events tamper-evident relative to retained anchors, not proof that every access was recorded.
- **Long-term renewal:** preserve verification material and renew evidence before hash algorithms, certificates or signature algorithms become inadequate, following an archival approach such as RFC 4998. Re-stamping cannot repair an already broken assurance.

## Implementation status

Every step through the stamp digest `D` exists in code — object digest, case manifest, batch tree, signed batch record and daily close — plus OTS submission, proof persistence, upgrades and structural inspection. On Dec 4, 2026, migrations 0005–0008, both APIs and the Worker were deployed to the existing hosting account with Worker secrets unset. No activation or external anchoring was demonstrated. Natural cron delivery remained unobserved when hosting-account access was lost during follow-up; the exact observations are in the [deployment record](admin.md#deployment-record-2026-12-04). No RFC 3161, Bitcoin verification or complete proof-bundle export exists. Each implemented part is limited as follows:

- `packages/ots` is the OTS adapter: it accepts a precomputed 32-byte digest, submits only a blinded commitment, upgrades pending proofs, exports standard `.ots` bytes, and reports `pending` / `bitcoin_attestation_present` — never "verified".
- `packages/server` (admin API) registers digests, persists the nonce before the first network byte, stores proofs and per-calendar failures, and exposes the operations behind Cloudflare Access. `D` still arrives in that layer as an opaque input — since A3 a layer rule, not a silence rule: the daily close (`src/close.ts`) is what computes it. The hardened upgrade loop runs hourly in the `legalpuente-ots` Worker (`workers/ots`), a zero-HTTP shell; the loop still never submits — the close, the one machine that registers `D`s (D-C, flipped at A3 by explicit decision), runs in the same Worker once a day at 04:00 UTC.
- `packages/schema` holds the manifest contract and the batch record contract (types and constants only): protocol version, object roles, the record shape, and `R`'s field list, signature context and log ID. The Worker imports these two files through narrow subpaths (`@legalpuente/schema/manifest`, `@legalpuente/schema/batch`) so its bundle stays free of the rest of the package.
- `packages/server/src/batch.ts` builds the register material: digests over the exact stored bytes (R2 evidence objects and the stored text of the sealed columns), the canonical record `M` (RFC 8785, restricted to strings, non-negative safe integers, null, arrays and objects — the serializer was checked against the RFC's own sample vectors and rejects lone surrogates as 3.2.2.2 requires), the case leaf `L`, and the RFC 6962 section 2.1 tree with strict inclusion verification. No HTTP, no actor; nothing leaves through any of it — the close, below, is the only later exit.
- Intake (`public.ts`) registers revision 0 of a case's manifest inside the case's insert transaction: if the stored objects cannot all be read back, nothing is stored (503) — a manifest can never list less than every sealed object the case has. Changed sealed work (`admin.ts`) appends a revision covering the full object set, new work text included; earlier revisions are never replaced and cases predating the table get revision 0 at their first work save. A revision is registered only when its own save's guarded update took, so concurrent saves of identical bytes register one revision; see [Case manifests](admin.md#case-manifests). All of this lives in `case_manifests` (migration 0007); the application treats revisions as append-only.
- `packages/server/src/close.ts` is the daily close (A3): at 04:00 UTC it freezes the day's open leaf set (every manifest revision not yet in a batch, in registration order — an empty batch has root `H(empty)` and closes like any other), signs `R` (protocol version, log ID, the signing key's `kid`, the batch number advancing by one, the scheduled UTC slot, the leaf count, the root, the previous record's `D`, null for genesis), computes `s` and `D = H(R || s)`, and preserves the exact canonical record bytes (migration `0008`, `ots_batch_records`, append-only in the database itself — triggers refuse every update and delete). One close per slot, enforced by real constraints; an overtaken close marks nothing, signs nothing into the log, and records a visible lost-race reason. The close registers `D` and submits its blinded commitment under its own machine identity (`worker:legalpuente-ots`, never in the audit log). Its tests recompute `R`, `s` and `D` from this proposal's construction text with fixed fictional keys, and pin the honesty rules: dark until the secrets are set (R8), only the blinded commitment ever leaves, a close-time submit outage leaves `D` `registered` with the failure as a row, and anchored material never mutates.
- Everything above registers digests of stored ciphertext: a custody claim, never a truth claim. When enabled, the scheduled close submits only `SHA-256(D || nonce)` to configured calendars, never individual object digests, manifests or case contents. `D` covers the record (including its root and metadata) and signature; failed submissions can be resumed with the same nonce, without changing the signed material.
- Local crash/runtime hardening: the signed record, leaf markings and OTS registration (including its nonce) commit in one transaction, so a failed registration closes nothing and a process stop after commit leaves a resumable D. Offline workerd/D1/R2 smoke tests exercise the production Worker bundle against a fictional intercepted calendar, including D1 JSON-array BLOB results and redirect rejection. They check signatures, byte digests and synthetic attestation presence only — not Bitcoin verification, automatic cron delivery, or production deployment. See [the offline checks and recovery handoff](admin.md#offline-ots-checks-and-handoff).
- The batch record, signing and daily close exist, and deployment is separate from activation: without the required Worker secrets (`OTS_BATCH_SIGNING`, `OTS_CALENDARS`) the close records an unavailable reason and closes nothing. Production was activated on Dec 4, 2026 ([deployment record](admin.md#deployment-record-2026-12-04)). Key custody (open decision 1) was decided then: the project lead holds the signing key, intended to be kept only as the Worker secret and in the organization's password manager (the import was pending at activation), separate from case-decryption keys. Its public key is published per `kid` on the PWA's origin, and the custodian's copy is the independent reference. RFC 3161, Bitcoin verification, full proof-bundle export, independent checkpoints and tombstone/deletion handling are not implemented. Configuration, recovery and local checks are in [admin.md](admin.md#opentimestamps).

## References

- [RFC 6962, section 2.1](https://www.rfc-editor.org/rfc/rfc6962.html#section-2.1): Merkle tree construction and inclusion proofs; this proposal reuses the tree rules, not the full Certificate Transparency protocol.
- [RFC 8785](https://www.rfc-editor.org/rfc/rfc8785.html): JSON Canonicalization Scheme.
- [RFC 3161](https://www.rfc-editor.org/rfc/rfc3161.html): Time-Stamp Protocol and TSA trust considerations.
- [RFC 4998](https://www.rfc-editor.org/rfc/rfc4998.html): Evidence Record Syntax and archival renewal.
- [OpenTimestamps](https://opentimestamps.org/) and [client documentation](https://github.com/opentimestamps/opentimestamps-client): timestamp proofs, pending-proof upgrades and privacy considerations.

The real-data safeguards in [security.md](security.md) still apply.
