/**
 * Batch construction units (A2): the restricted RFC 8785 canonicalization, the RFC 6962 batch tree, and the
 * case manifest record. All values are fictional; every expected digest is recomputed here from the
 * construction's literal definitions, so these tests would catch a hashing rule that drifted from the
 * proposal's text. Nothing in here is a 'verification' of anything but our own arithmetic.
 */
import { MANIFEST_PROTOCOL_VERSION, type CaseManifestRecord } from '@legalpuente/schema';
import { describe, expect, it } from 'vitest';
import { buildCaseManifest, canonicalJson, collectManifestObjects, inclusionPath, ManifestError, merkleRoot, verifyInclusion, type Canonical } from '../src/batch';
import { fakeEnv } from './fakes';

const enc = new TextEncoder();
const u8 = (bytes: number[]) => new Uint8Array(bytes);
const hex = (bytes: Uint8Array) => Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');

/** Literal SHA-256 over the concatenation of the given parts: the expected-value machine in these tests. */
async function H(...parts: Uint8Array<ArrayBuffer>[]): Promise<Uint8Array<ArrayBuffer>> {
  const preimage = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) {
    preimage.set(p, at);
    at += p.length;
  }
  return new Uint8Array(await crypto.subtle.digest('SHA-256', preimage));
}

describe('canonical JSON (RFC 8785, restricted)', () => {
  it('writes no whitespace, preserves array order, and sorts object keys by their UTF-16 code units', () => {
    expect(canonicalJson(null)).toBe('null');
    expect(canonicalJson(true)).toBe('true');
    expect(canonicalJson(0)).toBe('0');
    expect(canonicalJson(9007199254740991)).toBe('9007199254740991');
    expect(canonicalJson([3, 1, 2])).toBe('[3,1,2]');
    expect(canonicalJson({ b: 1, a: 2 })).toBe('{"a":2,"b":1}');
    // Code-unit order: \u000f < $ < Z < a < z < é < a surrogate pair (U+1D11E, first unit D834) < \uFFFD.
    // That last pair is the JCS quirk: sorting is on the UTF-16 code unit sequence, so a supplementary
    // character sorts before U+FFFD — code-unit order, not code-point or locale order.
    expect(canonicalJson({ z: 0, a: 0, 'é': 0, $: 0, Z: 0, '\u000f': 0, '\uFFFD': 0, '𝄞': 0 })).toBe(
      '{"\\u000f":0,"$":0,"Z":0,"a":0,"z":0,"é":0,"𝄞":0,"\uFFFD":0}',
    );
  });

  it('escapes only what JSON requires: quotes and backslashes, control characters per ECMAScript', () => {
    expect(canonicalJson('a"b\\c')).toBe('"a\\"b\\\\c"');
    // The predefined control characters take their short forms; the rest the long lowercase-hex form
    // (RFC 8785 3.2.2.2): never \u000a for a newline, always \u001f for the like.
    expect(canonicalJson('\u001f\u0007\n')).toBe('"\\u001f\\u0007\\n"');
    expect(canonicalJson('\u0008\u0009\u000a\u000c\u000d\u000b')).toBe('"\\b\\t\\n\\f\\r\\u000b"');
    // Everything at or past 0x20 stays literal, DEL included; nothing becomes an XML-safe escape.
    expect(canonicalJson('é€\u007f')).toBe('"é€\u007f"');
    expect(JSON.parse(canonicalJson('x'))).toBe('x');
  });

  it('serializes the RFC 8785 3.2.2 sample string (shown canonicalized in 3.2.3) to its exact bytes', () => {
    // The "string" field of the 3.2.2 sample document, written here by its code points:
    // € $ U+000F U+000A A ' B " \ \ " / — the RFC prints that field's canonical form as
    // "€$\u000f\nA'B\"\\\\\"/" (each quote and backslash escaped, U+000F in its lowercase \u form, U+000A
    // short as \n). The expected below transcribes those exact characters with \u005c for every backslash
    // and \u0022 for every quote, so no double-escape can hide in it.
    const value = '€$\u000F\u000AA\'B\u0022\u005C\u005C\u0022\u002F';
    expect(canonicalJson(value)).toBe('"\u20ac$\u005cu000f\u005cnA\'B\u005c\u0022\u005c\u005c\u005c\u005c\u005c\u0022/\u0022');
  });

  it('sorts the RFC 8785 3.2.3 test data in its documented order', () => {
    expect(
      canonicalJson({
        '€': 'Euro Sign',
        '\r': 'Carriage Return',
        'דּ': 'Hebrew Letter Dalet With Dagesh',
        '1': 'One',
        '😀': 'Emoji: Grinning Face',
        '\u0080': 'Control',
        'ö': 'Latin Small Letter O With Diaeresis',
      }),
    ).toBe(
      '{"\\r":"Carriage Return","1":"One","\u0080":"Control","ö":"Latin Small Letter O With Diaeresis",'
        + '"€":"Euro Sign","😀":"Emoji: Grinning Face","דּ":"Hebrew Letter Dalet With Dagesh"}',
    );
  });

  it('rejects what the restricted form cannot hash honestly', () => {
    expect(() => canonicalJson(-1)).toThrow();
    expect(() => canonicalJson(1.5)).toThrow();
    expect(() => canonicalJson(NaN)).toThrow();
    expect(() => canonicalJson(2 ** 53)).toThrow();
    expect(() => canonicalJson({ a: undefined } as unknown as Canonical)).toThrow();
    expect(() => canonicalJson([undefined] as unknown as Canonical[])).toThrow();
    expect(() => canonicalJson(BigInt(1) as unknown as Canonical)).toThrow();
    // RFC 8785 3.2.2.2: invalid Unicode (a lone surrogate) must terminate a compliant implementation
    // with an error — ES2019's "well-formed" JSON.stringify would instead quietly escape one as its
    // \uD8xx form, so writeString has to reject them itself. A valid pair, of course, stays literal.
    expect(() => canonicalJson('\uD800')).toThrow();
    expect(() => canonicalJson('\uDC00')).toThrow();
    expect(() => canonicalJson('a\uD800b')).toThrow();
    expect(() => canonicalJson('a\uD800')).toThrow();
    expect(() => canonicalJson('a\uDC00')).toThrow();
    expect(canonicalJson('\uD834\uDD1E')).toBe('"\uD834\uDD1E"');
  });
});

describe('the batch tree (RFC 6962 section 2.1)', () => {
  const leaves = async (n: number) => {
    const out: Uint8Array<ArrayBuffer>[] = [];
    for (let i = 0; i < n; i++) out.push(await H(u8([0x02, i])));
    return out;
  };

  it('gives the empty tree the root H(empty)', async () => {
    expect(hex(await merkleRoot([]))).toBe('e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855');
  });

  it('makes a single leaf its own root with an empty path', async () => {
    const [l0] = await leaves(1);
    const root = await merkleRoot([l0!]);
    expect(root).toEqual(l0!);
    expect(await inclusionPath([l0!], 0)).toEqual([]);
    expect(await verifyInclusion(l0!, 0, 1, [], root)).toBe(true);
  });

  it('hashes internal nodes as H(0x01 ‖ left ‖ right), splitting at the largest power of two below the size', async () => {
    const [l0, l1, l2] = await leaves(3);
    const two = await merkleRoot([l0!, l1!]);
    expect(two).toEqual(await H(u8([0x01]), l0!, l1!));
    const three = await merkleRoot([l0!, l1!, l2!]);
    expect(three).toEqual(await H(u8([0x01]), await H(u8([0x01]), l0!, l1!), l2!));
    const [a, b, c, d] = await leaves(4);
    const four = await merkleRoot([a!, b!, c!, d!]);
    expect(four).toEqual(await H(u8([0x01]), await H(u8([0x01]), a!, b!), await H(u8([0x01]), c!, d!)));
    // Order is part of the commitment: the same leaves in another order are another tree.
    expect(await merkleRoot([l1!, l0!])).not.toEqual(two);
  });

  it('produces an inclusion path that verifies for every leaf, from size 2 up to 8', async () => {
    for (const n of [2, 3, 4, 5, 7, 8]) {
      const tree = await leaves(n);
      const root = await merkleRoot(tree);
      for (let i = 0; i < n; i++) {
        const path = await inclusionPath(tree, i);
        expect(await verifyInclusion(tree[i]!, i, n, path, root)).toBe(true);
      }
    }
    await expect(inclusionPath(await leaves(3), 3)).rejects.toThrow();
    await expect(inclusionPath(await leaves(3), -1)).rejects.toThrow();
  });

  it('refuses paths that do not prove what they claim', async () => {
    const [l0, l1, l2] = await leaves(3);
    const two = await merkleRoot([l0!, l1!]);
    const three = await merkleRoot([l0!, l1!, l2!]);
    const pathOf0In3 = await inclusionPath([l0!, l1!, l2!], 0);
    expect(pathOf0In3).toEqual([l1!, l2!]);
    expect(await verifyInclusion(l0!, 0, 2, [l1!], two)).toBe(true);
    expect(await verifyInclusion(l0!, 1, 2, [l1!], two)).toBe(false); // claims the other index
    expect(await verifyInclusion(l0!, 0, 2, [l0!], two)).toBe(false); // wrong sibling
    expect(await verifyInclusion(l1!, 1, 2, [l1!], two)).toBe(false);
    expect(await verifyInclusion(l0!, 0, 2, [l1!, l1!], two)).toBe(false); // a longer path is not this proof
    expect(await verifyInclusion(l0!, 0, 3, pathOf0In3, three)).toBe(true);
    expect(await verifyInclusion(l0!, 0, 2, pathOf0In3, three)).toBe(false); // 3-leaf path against tree size 2
    expect(await verifyInclusion(l0!, 2, 3, pathOf0In3, three)).toBe(false); // index 0's path against index 2
    expect(await verifyInclusion(l0!, 2, 2, pathOf0In3, two)).toBe(false); // index beyond the claimed tree
    expect(await verifyInclusion(l0!, 0, 0, [], three)).toBe(false);
    expect(await verifyInclusion(l0!, 0, 1, [l1!], three)).toBe(false);
    expect(await verifyInclusion(await H(u8([0x99])), 0, 2, [l1!], two)).toBe(false); // another leaf
    expect(await verifyInclusion(l0!, 0, 2, [l1!], await H(two!, u8([0])))).toBe(false); // another root
  });
});

describe('the case manifest', () => {
  const record: CaseManifestRecord = {
    version: MANIFEST_PROTOCOL_VERSION,
    caseCode: 'LP-TEST-0001',
    revision: 0,
    objects: [{ objectId: 'testimony', role: 'testimony', byteLength: 3, sha256: '00'.repeat(32) }],
  };

  it('hashes the record over its canonical bytes and the leaf over 0x00 ‖ M', async () => {
    const built = await buildCaseManifest(record);
    expect(built.m).toBe(canonicalJson(record as unknown as Canonical));
    expect(built.mBytes).toEqual(enc.encode(built.m));
    expect(built.leaf).toEqual(await H(u8([0x00]), built.mBytes));
    expect(built.leafHex).toBe(hex(built.leaf));
  });

  it('rejects records a verifier could never reconstruct', async () => {
    const bad = async (r: unknown) => (await expect(buildCaseManifest(r as CaseManifestRecord)).rejects.toThrow());
    await bad({ ...record, version: 2 });
    await bad({ ...record, caseCode: '' });
    await bad({ ...record, revision: -1 });
    await bad({ ...record, objects: [] });
    await bad({ ...record, objects: [{ ...record.objects[0]!, sha256: '00'.repeat(31) }] });
    await bad({ ...record, objects: [{ ...record.objects[0]!, sha256: 'AB'.repeat(32) }] });
    await bad({ ...record, objects: [{ ...record.objects[0]!, byteLength: -1 }] });
    await bad({ ...record, objects: [{ ...record.objects[0]!, byteLength: 1.5 }] });
    await bad({ ...record, objects: [{ ...record.objects[0]!, objectId: '' }] });
    await bad({
      ...record,
      objects: [...record.objects, { ...record.objects[0]! }],
    });
    await bad({ ...record, objects: [{ ...record.objects[0]!, role: 'plaintext' as never }] });
    await expect(buildCaseManifest(record)).resolves.toBeDefined();
  });
});

describe('collecting the case objects', () => {
  it('hashes evidence from its stored bytes and columns from their exact text, ordered and role-tagged', async () => {
    const { env, objects } = fakeEnv();
    await env.EVIDENCE!.put('evidence/b-id', u8([9, 9]).buffer as ArrayBuffer);
    await env.EVIDENCE!.put('evidence/a-id', u8([7]).buffer as ArrayBuffer);
    const collected = await collectManifestObjects(env, ['b-id', 'a-id'], {
      testimony: 't-text',
      consent: 'c-text',
      identity: null,
    });
    expect(collected.map((o) => [o.objectId, o.role, o.byteLength])).toEqual([
      ['a-id', 'evidence', 1],
      ['b-id', 'evidence', 2],
      ['testimony', 'testimony', 6],
      ['consent', 'consent', 6],
    ]);
    expect(collected[0]!.sha256).toBe(hex(await H(u8([7]))));
    expect(collected[2]!.sha256).toBe(hex(await H(enc.encode('t-text'))));
    // A missing stored object or an unavailable bucket is an error, never a shorter list.
    objects.delete('evidence/a-id');
    await expect(collectManifestObjects(env, ['a-id'], { testimony: 't', consent: 'c', identity: null })).rejects.toMatchObject({ reason: 'evidence_mismatch' });
    await expect(collectManifestObjects({ ...env, EVIDENCE: undefined } as typeof env, ['a-id'], { testimony: 't', consent: 'c', identity: null })).rejects.toBeInstanceOf(ManifestError);
    // A case with no evidence rows collects its columns without any storage.
    await expect(collectManifestObjects({ ...env, EVIDENCE: undefined } as typeof env, [], { testimony: 't', consent: 'c', identity: null })).resolves.toHaveLength(2);
  });
});
