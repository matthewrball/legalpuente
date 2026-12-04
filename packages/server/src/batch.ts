/**
 * Batch construction (A2 of the evidence-verifiability proposal): digests over the exact stored bytes of the
 * sealed objects, case manifests, and the RFC 6962 batch tree. Everything here is internal bookkeeping over
 * ciphertext — registering a digest is a custody claim, never a truth claim, and nothing anywhere is
 * 'verified'. This module has no HTTP and no actor: public.ts builds the intake manifest inside the case's
 * insert transaction, admin.ts appends a work revision on a sealed work save, and the batch record, signature
 * and stamp digest D (A3) will be built from this same material. Nothing here leaves the system: no digest of
 * any sealed object is ever submitted anywhere until A3 computes D, and D itself only leaves through the
 * blinded, explicitly configured OTS path.
 *
 * Hashing rules (the proposal's Construction, verbatim): `h = H(o)` over the exact stored byte sequence; the
 * manifest `M` is a canonical record (RFC 8785, restricted here to strings, non-negative safe integers, null,
 * arrays and objects); the case leaf is `L = H(0x00 || M)`; internal tree nodes are `H(0x01 || left || right)`
 * with no padding and an empty tree's root `H(empty)`; an inclusion proof is the leaf index, tree size and
 * path. Records in the database keep the exact canonical bytes used for hashing.
 */
import {
  MANIFEST_PROTOCOL_VERSION,
  MANIFEST_ROLES,
  MANIFEST_SHA256,
  type CaseManifestRecord,
  type ManifestObject,
} from '@legalpuente/schema/manifest';
import type { Env } from './env';

/**
 * Why a manifest could not be built: the R2 bucket is unavailable, or an evidence row exists whose stored
 * object is missing. Both are storage trouble, not anything about the case; callers answer 503 and store
 * nothing, so a manifest can never list less than every sealed object the case actually has.
 */
export class ManifestError extends Error {
  constructor(
    public readonly reason: 'evidence_storage_unavailable' | 'evidence_mismatch',
  ) {
    super(reason);
  }
}

// --------------------------------------------------------------------------------------------------------------
// Canonical bytes (RFC 8785, restricted)
// --------------------------------------------------------------------------------------------------------------

/**
 * The values a canonical record may contain. Integers must be non-negative safe integers: JCS serializes
 * numbers exactly as ECMAScript does, so these are conformant by construction, and everything else (floats,
 * anything beyond the safe range) is rejected rather than silently mis-hashed.
 */
export type Canonical = null | boolean | number | string | Canonical[] | { [key: string]: Canonical };

/**
 * RFC 8785 JSON Canonicalization Scheme over {@link Canonical} values: no whitespace, object keys sorted by
 * their UTF-16 code units, strings escaped only where JSON requires it (control characters as lowercase
 * `\u00xx`, `"` and `\``), and integers as their ECMAScript serialization. Returns the canonical text; the
 * caller hashes its UTF-8 bytes.
 */
export function canonicalJson(value: Canonical): string {
  let out = '';
  const write = (v: Canonical): void => {
    if (v === null) return void (out += 'null');
    if (typeof v === 'boolean') return void (out += v ? 'true' : 'false');
    if (typeof v === 'number') {
      if (!Number.isSafeInteger(v) || v < 0) throw new Error(`non-canonical number: ${v}`);
      return void (out += v.toString(10));
    }
    if (typeof v === 'string') return writeString(v);
    if (Array.isArray(v)) {
      out += '[';
      v.forEach((item, i) => void (i && (out += ','), write(item)));
      return void (out += ']');
    }
    if (typeof v === 'object' && v !== null) {
      out += '{';
      let first = true;
      for (const key of Object.keys(v).sort()) {
        if (!first) out += ',';
        first = false;
        writeString(key);
        out += ':';
        // The value exists (its key was just read); undefined values must throw inside `write`, not here.
        write((v as Record<string, Canonical>)[key] as Canonical);
      }
      return void (out += '}');
    }
    throw new Error(`non-canonical value: ${String(v)}`);
  };

  const writeString = (s: string): void => {
    // Strings serialize exactly as ECMAScript's JSON.stringify does, which is what RFC 8785 3.2.2.2 builds
    // its string serialization on (and what its 3.2.2 sample document calls): the short forms \b \t \n \f \r
    // for the five predefined control characters, the lowercase \u form for the rest of U+0000–U+001F, `\"`
    // and `\\` escaped, everything else (U+0020 and up, `/` and U+2028 included) as is.
    // RFC 8785 3.2.2.2 also requires that invalid Unicode — a lone surrogate — terminates a compliant
    // implementation with an error, while ES2019's "well-formed" JSON.stringify quietly escapes one as
    // its \uD8xx form instead. Surrogates are therefore checked first: without that, a record could hash
    // into bytes a strict third-party verifier's JCS implementation would refuse to process.
    for (let i = 0; i < s.length; i++) {
      const code = s.charCodeAt(i);
      // A low surrogate the loop reaches was not consumed by a high one, so it is lone; a high one must be
      // followed by a low one (and charCodeAt past the end is NaN, which fails the range check).
      if (code >= 0xdc00 && code <= 0xdfff) throw new Error(`lone surrogate at ${i}`);
      if (code >= 0xd800 && code <= 0xdbff) {
        const next = s.charCodeAt(i + 1);
        if (!(next >= 0xdc00 && next <= 0xdfff)) throw new Error(`lone surrogate at ${i}`);
        i++; // a valid pair: JSON.stringify keeps both of its code units as literal characters
      }
    }
    out += JSON.stringify(s);
  };

  write(value);
  return out;
}

// --------------------------------------------------------------------------------------------------------------
// Digests
// --------------------------------------------------------------------------------------------------------------

// Exported for the signature layer (src/close.ts) as well: the leaf hashing in here and the record hashing
// and signing there are one construction (the proposal's `H`), and there must be exactly one
// implementation of each of these in the system.
export async function sha256(bytes: Uint8Array<ArrayBuffer>): Promise<Uint8Array<ArrayBuffer>> {
  return new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
}

export function toHex(bytes: Uint8Array): string {
  let hex = '';
  for (const b of bytes) hex += b.toString(16).padStart(2, '0');
  return hex;
}

export function concat(parts: Uint8Array<ArrayBuffer>[]): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}

function equalBytes(a: Uint8Array, b: Uint8Array): boolean {
  return a.length === b.length && a.every((byte, i) => byte === b[i]);
}

/** `h = H(o)` over one sealed object's exact stored bytes. */
async function hashStoredObject(bytes: Uint8Array<ArrayBuffer>): Promise<Pick<ManifestObject, 'byteLength' | 'sha256'>> {
  return { byteLength: bytes.length, sha256: toHex(await sha256(bytes)) };
}

// --------------------------------------------------------------------------------------------------------------
// The case manifest
// --------------------------------------------------------------------------------------------------------------

/** The sealed case columns as stored: the exact text that was hashed is the exact text in the row. */
export interface SealedColumns {
  testimony: string;
  consent: string;
  identity: string | null;
  /** Present from the first sealed work save; it is the work text of that revision, not the live column. */
  work?: string;
}

/**
 * The manifest's ordered object list: evidence objects by `objectId` ascending, then the sealed columns in
 * role order. Evidence is hashed from R2 (the truth); columns from their exact stored text. A missing stored
 * object or an unavailable bucket is a {@link ManifestError} — never a shorter list.
 */
export async function collectManifestObjects(
  env: Env,
  evidenceIds: string[],
  columns: SealedColumns,
): Promise<ManifestObject[]> {
  const objects: ManifestObject[] = [];
  for (const objectId of [...evidenceIds].sort()) {
    if (!env.EVIDENCE) throw new ManifestError('evidence_storage_unavailable');
    const object = await env.EVIDENCE.get(`evidence/${objectId}`);
    if (!object) throw new ManifestError('evidence_mismatch');
    objects.push({ objectId, role: 'evidence', ...(await hashStoredObject(new Uint8Array(await new Response(object.body).arrayBuffer()))) });
  }
  const sealed: ReadonlyArray<readonly ['testimony' | 'consent' | 'identity', string | null]> = [
    ['testimony', columns.testimony],
    ['consent', columns.consent],
    ['identity', columns.identity],
  ];
  for (const [name, text] of sealed) {
    if (text === null || text === undefined) continue;
    objects.push({ objectId: name, role: name, ...(await hashStoredObject(new TextEncoder().encode(text))) });
  }
  if (columns.work !== null && columns.work !== undefined) {
    objects.push({ objectId: 'work', role: 'work', ...(await hashStoredObject(new TextEncoder().encode(columns.work))) });
  }
  return objects;
}

/**
 * Guards the record before anything is hashed: the manifest is a verification contract, so a bad record must
 * fail loudly here, not silently hash into something a verifier can never reconstruct.
 */
function assertManifest(record: CaseManifestRecord): void {
  if (record.version !== MANIFEST_PROTOCOL_VERSION) throw new Error('manifest version');
  if (typeof record.caseCode !== 'string' || record.caseCode === '') throw new Error('manifest caseCode');
  if (!Number.isSafeInteger(record.revision) || record.revision < 0) throw new Error('manifest revision');
  if (!Array.isArray(record.objects) || record.objects.length === 0) throw new Error('manifest objects');
  const seen = new Set<string>();
  for (const object of record.objects) {
    if (!MANIFEST_ROLES.includes(object.role)) throw new Error(`manifest role: ${object.role}`);
    if (typeof object.objectId !== 'string' || object.objectId === '' || seen.has(object.objectId)) {
      throw new Error('manifest objectId');
    }
    seen.add(object.objectId);
    if (!Number.isSafeInteger(object.byteLength) || object.byteLength < 0) throw new Error('manifest byteLength');
    if (typeof object.sha256 !== 'string' || !MANIFEST_SHA256.test(object.sha256)) throw new Error('manifest sha256');
  }
}

/** The built manifest: the record, its canonical bytes `M`, and the case leaf `L = H(0x00 || M)`. */
export interface BuiltManifest {
  record: CaseManifestRecord;
  /** The canonical record text, exactly as stored and hashed. */
  m: string;
  mBytes: Uint8Array<ArrayBuffer>;
  leaf: Uint8Array<ArrayBuffer>;
  leafHex: string;
}

export async function buildCaseManifest(record: CaseManifestRecord): Promise<BuiltManifest> {
  assertManifest(record);
  // The record is a closed interface, so it carries no index signature for the canonical value type; its
  // shape was validated above and every value in it is re-checked by the serializer itself.
  const m = canonicalJson(record as unknown as Canonical);
  const mBytes = new TextEncoder().encode(m);
  const leaf = await sha256(concat([new Uint8Array([0x00]), mBytes]));
  return { record, m, mBytes, leaf, leafHex: toHex(leaf) };
}

// --------------------------------------------------------------------------------------------------------------
// The batch tree (RFC 6962 section 2.1)
// --------------------------------------------------------------------------------------------------------------

const NODE_PREFIX = 0x01;

/** The largest power of two strictly less than `n`, for `n > 1`. */
function splitLength(n: number): number {
  let k = 1;
  while (k * 2 < n) k *= 2;
  return k;
}

/** `MTH` over `leaves[lo:hi]`; ranges are never empty, and an empty list is handled at the top only. */
async function mth(leaves: Uint8Array<ArrayBuffer>[], lo: number, hi: number): Promise<Uint8Array<ArrayBuffer>> {
  if (hi - lo === 1) return leaves[lo]!;
  const k = lo + splitLength(hi - lo);
  return hashNode(await mth(leaves, lo, k), await mth(leaves, k, hi));
}

async function hashNode(left: Uint8Array<ArrayBuffer>, right: Uint8Array<ArrayBuffer>): Promise<Uint8Array<ArrayBuffer>> {
  return sha256(concat([new Uint8Array([NODE_PREFIX]), left, right]));
}

/**
 * The tree root over the leaves (each already a case leaf `L`), RFC 6962 section 2.1: no padding, and the
 * empty tree's root is `H(empty)` — an empty daily batch has a root like any other, per the proposal.
 */
export async function merkleRoot(leaves: Uint8Array<ArrayBuffer>[]): Promise<Uint8Array<ArrayBuffer>> {
  if (leaves.length === 0) return sha256(new Uint8Array(0));
  return mth(leaves, 0, leaves.length);
}

/**
 * The RFC 6962 inclusion path for `leaves[index]`: one hash per tree level, in the order the verifier
 * consumes them. Together with the leaf index and tree size it is the complete proof material.
 */
export async function inclusionPath(leaves: Uint8Array<ArrayBuffer>[], index: number): Promise<Uint8Array<ArrayBuffer>[]> {
  if (!Number.isSafeInteger(index) || index < 0 || index >= leaves.length) throw new Error('index out of range');
  const path: Uint8Array<ArrayBuffer>[] = [];
  const walk = async (lo: number, hi: number): Promise<void> => {
    if (hi - lo === 1) return;
    const k = lo + splitLength(hi - lo);
    if (index < k) {
      await walk(lo, k);
      path.push(await mth(leaves, k, hi));
    } else {
      await walk(k, hi);
      path.push(await mth(leaves, lo, k));
    }
  };
  await walk(0, leaves.length);
  return path;
}

/**
 * Recomputes the root from a leaf, its index, the tree size and a path. It refuses short, long, or fractional
 * paths (an index out of its tree size) — the same honest strictness a third-party verifier will one day
 * apply to a proof bundle. Returns whether the recomputed root equals `root`.
 */
/**
 * Recomputes the root from a leaf, its index, the tree size and a path. The path is consumed in the order
 * the leaves' own ranges produce it — from the level just above the leaf to the top — so the same walk that
 * `inclusionPath` records bottom-up is replayed here over the split sides (which side of each level's split
 * the index falls on), and every element is combined in that order. It refuses short, long, or fractional
 * paths (an index out of its tree size) — the same honest strictness a third-party verifier will one day
 * apply to a proof bundle. Returns whether the recomputed root equals `root`.
 */
export async function verifyInclusion(
  leaf: Uint8Array<ArrayBuffer>,
  index: number,
  treeSize: number,
  path: Uint8Array<ArrayBuffer>[],
  root: Uint8Array<ArrayBuffer>,
): Promise<boolean> {
  if (!Number.isSafeInteger(index) || !Number.isSafeInteger(treeSize)) return false;
  if (index < 0 || treeSize < 1 || index >= treeSize) return false;
  // The split sides in path order (the level just above the leaf first), exactly as the walk over the
  // index's ranges records them: true means the index fell left of its level's split, so the path element
  // for that level is the right-hand sibling.
  const sides: boolean[] = [];
  const record = (lo: number, hi: number): void => {
    if (hi - lo === 1) return;
    const k = lo + splitLength(hi - lo);
    if (index < k) {
      record(lo, k);
      sides.push(true);
    } else {
      record(k, hi);
      sides.push(false);
    }
  };
  record(0, treeSize);
  if (sides.length !== path.length) return false;
  let node: Uint8Array<ArrayBuffer> = leaf;
  for (let i = 0; i < path.length; i++) {
    node = sides[i]! ? await hashNode(node, path[i]!) : await hashNode(path[i]!, node);
  }
  return equalBytes(node, root);
}
