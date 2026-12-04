/**
 * The case manifest and batch material: the verification contract of the evidence-verifiability proposal
 * (docs/evidence-verifiability.md). A manifest is built by the server from the exact bytes it stores — R2
 * evidence objects and the stored text of the sealed case columns — and nothing else: it registers digests of
 * ciphertext, which is a custody claim, never a truth claim, and nothing is 'verified' anywhere in here.
 *
 * A manifest record is hashed over its canonical bytes (RFC 8785 JSON Canonicalization Scheme, restricted to
 * strings, non-negative safe integers, null, arrays and objects), `L = H(0x00 || M)`, and becomes one leaf of
 * a daily batch tree (RFC 6962 section 2.1). Revisions are append-only: corrections and additions create a
 * new manifest revision; an anchored manifest is never replaced.
 */

/** Bumped whenever the record shape or hashing of a manifest changes; old records keep their version. */
export const MANIFEST_PROTOCOL_VERSION = 1;

/**
 * What a registered object is in the custody of the case. Roles describe where the bytes live, not what they
 * say: `evidence` is an R2 object, `testimony` / `consent` / `identity` / `work` are the stored text of the
 * sealed case columns.
 */
export const MANIFEST_ROLES = ['evidence', 'testimony', 'consent', 'identity', 'work'] as const;
export type ManifestRole = (typeof MANIFEST_ROLES)[number];

/** Lowercase hexadecimal, as every digest in a record is written. */
export const MANIFEST_SHA256 = /^[0-9a-f]{64}$/;

/** One registered object: the exact stored byte sequence, its length, and `H` over those bytes. */
export interface ManifestObject {
  /** R2 upload id for evidence; the column name for a sealed column object. Unique within a manifest. */
  objectId: string;
  role: ManifestRole;
  byteLength: number;
  sha256: string;
}

/**
 * The case manifest `M`. `caseCode` is the opaque case id; `revision` is 0 at intake and advances by one on
 * every later registration of the case's object set (a sealed work save). Object list order is preserved and
 * fixed by the server: evidence by `objectId` ascending, then the sealed columns in role order.
 */
export interface CaseManifestRecord {
  version: number;
  caseCode: string;
  revision: number;
  objects: ManifestObject[];
}
