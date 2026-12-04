import { newTree, read, verify as evaluatePaths, write, type Leaf, type Timestamp, type Tree } from '@vitrified/typescript-opentimestamps';

export type OtsErrorCode =
  | 'invalid_digest'
  | 'invalid_nonce'
  | 'invalid_configuration'
  | 'invalid_proof'
  | 'digest_mismatch'
  | 'untrusted_calendar'
  | 'request_failed'
  | 'timeout'
  | 'bad_response'
  | 'not_found'
  | 'response_too_large';

/** Deliberately excludes response bodies, proof contents and underlying fetch error messages. */
export class OtsError extends Error {
  constructor(readonly code: OtsErrorCode) {
    super(code);
    this.name = 'OtsError';
  }
}

export type OtsProofStatus = 'pending' | 'bitcoin_attestation_present' | 'no_supported_attestation';

export interface OtsInspection {
  /** An attestation is a claim until independently checked against Bitcoin. Never means verified. */
  readonly status: OtsProofStatus;
  readonly pendingCalendars: readonly string[];
  readonly bitcoinHeights: readonly number[];
}

const MAX_PROOF_BYTES = 65_536;
const MAX_TREE_DEPTH = 128;
const MAX_TREE_NODES = 2_048;
const MAX_LEAVES = 128;
const MAX_MESSAGE_BYTES = 4_096;

export function equalBytes(a: Uint8Array, b: Uint8Array): boolean {
  return a.length === b.length && a.every((value, index) => value === b[index]);
}

export function copy32(value: Uint8Array, code: 'invalid_digest' | 'invalid_nonce'): Uint8Array<ArrayBuffer> {
  if (!(value instanceof Uint8Array) || value.length !== 32) throw new OtsError(code);
  return new Uint8Array(value);
}

export function mergeTree(target: Tree, source: Tree): void {
  target.leaves.incorporate(source.leaves);
  target.edges.incorporate(source.edges);
}

/** Bound traversal before asking the SDK to evaluate any operation paths. */
function leafParents(tree: Tree, initialLength = 32): Map<Leaf, Tree> {
  const parents = new Map<Leaf, Tree>();
  const stack = [{ tree, depth: 0, messageLength: initialLength }];
  let nodes = 0;
  let leaves = 0;
  while (stack.length) {
    const current = stack.pop()!;
    if (++nodes > MAX_TREE_NODES || current.depth > MAX_TREE_DEPTH) throw new OtsError('invalid_proof');
    for (const leaf of current.tree.leaves.values()) {
      if (++leaves > MAX_LEAVES) throw new OtsError('invalid_proof');
      if (leaf.type === 'bitcoin' && (current.messageLength !== 32 || !Number.isSafeInteger(leaf.height) || leaf.height < 0 || leaf.height > 0xffff_ffff)) {
        throw new OtsError('invalid_proof');
      }
      parents.set(leaf, current.tree);
    }
    for (const [operation, child] of current.tree.edges.entries()) {
      let length = current.messageLength;
      switch (operation.type) {
        case 'append':
        case 'prepend':
          if (!operation.operand.length || operation.operand.length > MAX_MESSAGE_BYTES) throw new OtsError('invalid_proof');
          length += operation.operand.length;
          break;
        case 'hexlify': length *= 2; break;
        case 'sha1':
        case 'ripemd160': length = 20; break;
        case 'sha256':
        case 'keccak256': length = 32; break;
        case 'reverse': break;
      }
      // Size tracking, not a second crypto implementation: actual operations are evaluated by the SDK.
      if (length > MAX_MESSAGE_BYTES) throw new OtsError('invalid_proof');
      stack.push({ tree: child, depth: current.depth + 1, messageLength: length });
    }
  }
  return parents;
}

function readBoundedProof(proof: Uint8Array, initialLength?: number): Timestamp {
  if (!(proof instanceof Uint8Array) || proof.length === 0 || proof.length > MAX_PROOF_BYTES) throw new OtsError('invalid_proof');
  let timestamp: Timestamp;
  try {
    timestamp = read(proof);
    leafParents(timestamp.tree, initialLength ?? timestamp.fileHash.value.length);
  } catch {
    throw new OtsError('invalid_proof');
  }
  return timestamp;
}

export function decodeProof(expectedDigest: Uint8Array, proof: Uint8Array): Timestamp {
  const digest = copy32(expectedDigest, 'invalid_digest');
  const timestamp = readBoundedProof(proof);
  if (timestamp.fileHash.algorithm !== 'sha256' || !equalBytes(timestamp.fileHash.value, digest)) throw new OtsError('digest_mismatch');
  return timestamp;
}

/** A calendar returns a bare tree. Let the SDK generate its detached prefix and parse its wire format. */
export function decodeCalendarTree(body: Uint8Array, initialLength: number): Tree {
  const digest = new Uint8Array(32);
  const prefix = write({ version: 1, fileHash: { algorithm: 'sha256', value: digest }, tree: newTree() });
  const detached = new Uint8Array(prefix.length + body.length);
  detached.set(prefix);
  detached.set(body, prefix.length);
  return readBoundedProof(detached, initialLength).tree;
}

export function inspectTimestamp(timestamp: Timestamp): OtsInspection {
  const pending = new Set<string>();
  const heights = new Set<number>();
  for (const leaf of leafParents(timestamp.tree, timestamp.fileHash.value.length).keys()) {
    if (leaf.type === 'pending') pending.add(leaf.url.href);
    if (leaf.type === 'bitcoin') heights.add(leaf.height);
  }
  return {
    status: heights.size ? 'bitcoin_attestation_present' : pending.size ? 'pending' : 'no_supported_attestation',
    pendingCalendars: [...pending].sort(),
    bitcoinHeights: [...heights].sort((a, b) => a - b),
  };
}

/** Pure local inspection. In particular, this never contacts a calendar or block explorer. */
export function inspectOtsProof(expectedDigest: Uint8Array, proof: Uint8Array): OtsInspection {
  return inspectTimestamp(decodeProof(expectedDigest, proof));
}

export interface PendingTarget {
  readonly url: string;
  readonly message: Uint8Array;
  readonly parent: Tree;
}

export async function pendingTargets(timestamp: Timestamp): Promise<PendingTarget[]> {
  const parents = leafParents(timestamp.tree);
  const targets: PendingTarget[] = [];
  try {
    // The SDK's evaluator is used only to compute operation results. We supply the sole callback:
    // no built-in verifier, calendar transport or explorer is invoked, and no verified time is returned.
    const result = await evaluatePaths(timestamp, {
      collect: async (message, leaf) => {
        if (leaf.type === 'pending') targets.push({ url: leaf.url.href, message: new Uint8Array(message), parent: parents.get(leaf)! });
        return undefined;
      },
    });
    if (Object.keys(result.errors).length) throw new OtsError('invalid_proof');
  } catch {
    throw new OtsError('invalid_proof');
  }
  return targets;
}

export function encodeProof(expectedDigest: Uint8Array, timestamp: Timestamp): Uint8Array<ArrayBuffer> {
  try {
    const proof = new Uint8Array(write(timestamp));
    decodeProof(expectedDigest, proof);
    return proof;
  } catch {
    throw new OtsError('invalid_proof');
  }
}
