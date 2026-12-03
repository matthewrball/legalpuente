# Threat model

Status: initial proposal, not a security assessment. Fictional data only.
Scope: evidence integrity and verifiable registration records only; no backend implementation decisions.

## Verification goal

A reviewer can verify that a file matches the bytes registered in a signed evidence manifest, and that the manifest was signed by a trusted evidence custodian key. This does not establish who created the evidence or whether its contents are true.

## Minimal crypto proposal

- Hash each evidence file with SHA-256.
- Register its evidence ID, digest, byte length and manifest version in a manifest.
- Sign the exact manifest bytes using Ed25519. Preserve those bytes for verification rather than reserializing JSON.
- Verify the signature using an independently trusted custodian public key, then recompute the file digest and length.
- Treat transformed files (for example, metadata-stripped images) as separate artifacts with their own digests and a signed reference to the source digest. That reference records a claim, not proof of the transformation.

Trust begins when the custodian registers the file. Changes or fabrication before that point are not detected. A public key supplied alongside a file is not, by itself, trustworthy.

## Threats and limits

| Threat | Protection or limitation |
|---|---|
| File modification, substitution or truncation | Digest verification fails against the trusted signed manifest. |
| Manifest alteration or evidence ID substitution | Signature verification fails. |
| Replacement of both file and manifest | Requires a trusted signing key to pass verification; trusting an attacker-supplied key defeats this protection. |
| Compromised or dishonest signer | Can register false evidence or sign replacement records. Cryptography alone cannot prevent this. |
| Deletion or replay of an older valid record | Not detected by this minimal scheme; it provides neither availability nor freshness. |

## Open decisions

- Who acts as the evidence custodian and holds the signing key?
- How do reviewers obtain trusted public keys and handle key compromise?
- What exact manifest format and file-registration point do we use?

Narrowing this proposal does not remove the real-data safeguards in [security.md](security.md).
