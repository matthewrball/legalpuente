# OpenTimestamps adapter

`@legalpuente/ots` is a stateless TypeScript library for the OTS part of the [evidence verifiability proposal](../../docs/evidence-verifiability.md). It accepts the precomputed SHA-256 signed-batch digest `D`; it does not receive cases, plaintext, keys or manifests.

This is an initial implementation for fictional data, not a security-reviewed production service. It is not wired into intake or deployed.

## Boundary

- `prepareOtsRequest(D)` copies the 32-byte digest and generates a random 32-byte nonce. It makes no network request.
- `adapter.submit(request)` sends only `SHA-256(D || nonce)` to the configured calendars. The resulting standard detached `.ots` proof still identifies `D` as its SHA-256 digest; it includes the blinding operations rather than silently rehashing `D` as a file.
- `adapter.upgrade(D, proof)` checks the proof's digest, queries allowed pending paths, and merges responses without removing earlier pending paths. A claimed Bitcoin attestation does not stop later retries.
- `inspectOtsProof(D, proof)` performs local structural inspection and digest matching. It returns pending calendar URLs and claimed Bitcoin heights, **not Bitcoin verification or an authenticated time**.

Submission can return a proof alongside per-calendar failures. If every calendar fails or returns an unacceptable response, it returns `status: 'unsubmitted'` and `proof: null`. Failed upgrades retain the earlier proof. Invalid local inputs throw `OtsError` before network access.

The caller owns persistence, concurrency control, scheduling, retry/backoff and independent Bitcoin verification. There is no database, cron job, intake hashing, batch construction, signing, RFC 3161 implementation, automatic explorer fallback or phone change in this package.

## Usage

```ts
import { createOtsAdapter, inspectOtsProof, prepareOtsRequest } from '@legalpuente/ots';

const adapter = createOtsAdapter({
  calendars: [
    'https://alice.btc.calendar.opentimestamps.org',
    'https://bob.btc.calendar.opentimestamps.org',
  ],
  timeoutMs: 10_000,
});

// D is the 32-byte SHA-256 digest covering the signed batch record.
const request = prepareOtsRequest(D);
// Persist request.digest and request.nonce losslessly BEFORE submission, outside this adapter.
// Restore and reuse that request on retry; do not generate a new nonce for every attempt.
const result = await adapter.submit(request);
// Persist any returned proof and handle result.errors even when a proof is available.

if (result.proof) {
  const upgraded = await adapter.upgrade(D, result.proof);
  if (upgraded.proof) {
    // These bytes can be exported as a standard .ots file. Persist them before discarding old state.
    const inspection = inspectOtsProof(D, upgraded.proof);
    // 'bitcoin_attestation_present' means ready for independent verification, NOT verified.
  }
}
```

Persist byte arrays as bytes or explicitly encode them (for example, base64); plain `JSON.stringify` does not preserve their type. The adapter returns copied, serialized proof bytes and does not write to disk. The caller must merge/preserve previously accepted proofs when retrying submissions or handling concurrent jobs; a new submission result is not a replacement policy for existing state.

## Network and proof safeguards

- Explicit HTTPS calendar allowlist; no implicit defaults. Upgrade URLs embedded in a proof are untrusted until matched against that allowlist. Configure trusted public calendars, not arbitrary user-supplied URLs.
- Redirects are rejected. Credentials are omitted. Deadlines cover both fetching and streaming the response, and abort the request on timeout.
- Calendar responses are limited to 10,000 bytes while streaming, independently of `Content-Length`. Detached proofs are limited to 64 KiB, 128 tree levels, 2,048 nodes and 128 leaves; operation messages are bounded to the OTS 4,096-byte limit.
- A calendar answering 404 on an upgrade GET is reported as `not_found`: while a commitment waits on Bitcoin that is the normal answer, i.e. waiting rather than failure. Only upgrades: a 404 on a submission POST is `bad_response`.
- Unsupported-only responses, malformed proofs and mismatched digests are not accepted as successful submissions. Errors do not expose remote bodies or underlying fetch exception messages.
- Calendar responses remain untrusted claims. A calendar can provide a fake Bitcoin height; this package does not turn that into a verified timestamp. Independent verification must check the expected digest, proof operations and Bitcoin commitment under an explicitly chosen trust policy.
- Proofs expose nonces, calendar references and any included attestation paths. Keep them private unless disclosure is authorized; they are not anonymous receipts.

## Dependency and checks

The codec and local operation evaluator are provided by `@vitrified/typescript-opentimestamps`, pinned to `0.2.2`, an independent implementation licensed **LGPL-3.0-or-later**. Its built-in calendar and explorer clients are not used. LegalPuente's transport policy is implemented here; this is not a claim that the dependency has been independently audited. Review applicable license obligations before redistribution or bundling.

```sh
pnpm --filter @legalpuente/ots typecheck
pnpm --filter @legalpuente/ots test
```

Tests use mocked calendars, synthetic Bitcoin attestations and a deterministic fixture generated with the official Python OTS library. They do not submit real data to calendars or claim live Bitcoin verification. No Python runtime is required to use or test this package.
