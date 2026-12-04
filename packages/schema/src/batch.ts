/**
 * The batch record contract (A3 of the evidence-verifiability proposal, docs/evidence-verifiability.md):
 * what the daily close signs. Everything here is a verification contract, like the manifest contract in
 * manifest.ts: types and constants only, no logic, no i18n, nothing the PWA sends or reads.
 *
 * The record `R` is a canonical record (RFC 8785, the same restricted form as the manifest record `M`);
 * the signature `s` is `Ed25519.Sign(sk, UTF8(BATCH_SIGNATURE_CONTEXT) || 0x00 || R)` over the exact
 * canonical record bytes, and the stamp digest `D = H(R || s)` covers the record and the raw 64-byte
 * signature together. `s` and `D` are not part of `R`. A signed record registers a custody claim over the
 * closed leaf set — a batch tree root and nothing about any plaintext — and nothing anywhere is 'verified'.
 */

/**
 * Bumped whenever the record shape or hashing of a batch record changes; old records keep their version.
 */
export const BATCH_PROTOCOL_VERSION = 1;

/**
 * Binds every tree and record to this case log. Changing it starts a new log: the first record after the
 * change should be a new genesis (a null `previousDigest`), and records of the two logs are never compared.
 */
export const BATCH_LOG_ID = 'legalpuente';

/**
 * Domain separation for the batch signature (the proposal's Construction, verbatim): the key signs
 * `UTF8("legalpuente/batch/v1") || 0x00 || R`, so a signature over a batch record can never be replayed as
 * or confused with any other protocol use of the same custodian key.
 */
export const BATCH_SIGNATURE_CONTEXT = 'legalpuente/batch/v1';

/** Lowercase hexadecimal, as every digest in a record is written. */
export const BATCH_SHA256 = /^[0-9a-f]{64}$/;

/** One slot per UTC calendar date: the daily cutoff closes at most one batch per slot. */
export const BATCH_SLOT = /^\d{4}-\d{2}-\d{2}$/;

/**
 * The batch record `R`. `keyId` is the signing key's `kid` (rotation is a new key and a new `kid`; old
 * records keep the `keyId` that actually signed them). `batchNumber` advances by one and `slot` is the
 * scheduled UTC cutoff the batch closed at — a custodian claim, not an independently proven time.
 * `leafCount` is the frozen size of the closed leaf set (leaf order is fixed at closure) and `root` is the
 * RFC 6962 root over it, `H(empty)` for an empty batch. `previousDigest` is the previous batch record's
 * `D`, null for the genesis record.
 */
export interface BatchRecord {
  version: number;
  logId: string;
  keyId: string;
  batchNumber: number;
  slot: string;
  leafCount: number;
  root: string;
  previousDigest: string | null;
}
