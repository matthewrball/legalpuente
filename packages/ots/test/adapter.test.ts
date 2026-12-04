import { newTree, write, type Leaf, type Op, type Timestamp } from '@vitrified/typescript-opentimestamps';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createOtsAdapter, inspectOtsProof, prepareOtsRequest, type OtsRequest } from '../src/index';

const CALENDAR = 'https://calendar.example';
const SECOND = 'https://second.example';
const DIGEST = new Uint8Array(32).fill(0x12);
const NONCE = new Uint8Array(32).fill(0x34);
const request = (): OtsRequest => ({ digest: new Uint8Array(DIGEST), nonce: new Uint8Array(NONCE) });
const pending = (url = CALENDAR): Leaf => ({ type: 'pending', url: new URL(url) });
const bitcoin = (height = 123): Leaf => ({ type: 'bitcoin', height });

function timestamp(leaves: Leaf[], operations: Op[] = [], digest: Uint8Array = DIGEST): Timestamp {
  const tree = newTree();
  let tip = tree;
  for (const operation of operations) {
    const child = newTree();
    tip.edges.add(operation, child);
    tip = child;
  }
  for (const leaf of leaves) tip.leaves.add(leaf);
  return { version: 1, fileHash: { algorithm: 'sha256', value: digest }, tree };
}

function calendarBody(leaves: Leaf[] = [pending()], operations: Op[] = []): Uint8Array<ArrayBuffer> {
  const prefix = write(timestamp([])).length;
  return new Uint8Array(write(timestamp(leaves, operations)).slice(prefix));
}

function replying(leaves: Leaf[] = [pending()], operations: Op[] = []) {
  return vi.fn<typeof fetch>(async () => new Response(calendarBody(leaves, operations)));
}

async function hash(bytes: Uint8Array): Promise<Uint8Array<ArrayBuffer>> {
  return new Uint8Array(await crypto.subtle.digest('SHA-256', new Uint8Array(bytes)));
}

function hex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function unhex(value: string): Uint8Array<ArrayBuffer> {
  return Uint8Array.from(value.match(/../g)!, (byte) => parseInt(byte, 16));
}

afterEach(() => vi.restoreAllMocks());

describe('request preparation and configuration', () => {
  it('copies D and generates a fresh 32-byte nonce without contacting a service', () => {
    const input = new Uint8Array(DIGEST);
    const first = prepareOtsRequest(input);
    const second = prepareOtsRequest(input);
    input.fill(0);
    expect(first.digest).toEqual(DIGEST);
    expect(first.nonce.length).toBe(32);
    expect(second.nonce).not.toEqual(first.nonce);
  });

  it.each([0, 31, 33])('refuses a %i-byte digest', (length) => {
    expect(() => prepareOtsRequest(new Uint8Array(length))).toThrow('invalid_digest');
  });

  it.each([
    { calendars: [] }, { calendars: ['http://calendar.example'] }, { calendars: ['not-a-url'] },
    { calendars: ['https://user:password@calendar.example'] }, { calendars: ['https://calendar.example?token=secret'] },
    { calendars: ['https://calendar.example#fragment'] },
  ])('refuses invalid calendar policy: $calendars', ({ calendars }) => {
    expect(() => createOtsAdapter({ calendars })).toThrow('invalid_configuration');
  });

  it.each([0, -1, NaN, Infinity, 0.5, 60_001])('refuses invalid deadline %s', (timeoutMs) => {
    expect(() => createOtsAdapter({ calendars: [CALENDAR], timeoutMs })).toThrow('invalid_configuration');
  });

  it('refuses more than eight distinct calendars', () => {
    expect(() => createOtsAdapter({ calendars: Array.from({ length: 9 }, (_, i) => `https://calendar${i}.example`) })).toThrow('invalid_configuration');
  });

  it('validates a restored nonce before any network request', async () => {
    const fetcher = replying();
    await expect(createOtsAdapter({ calendars: [CALENDAR], fetch: fetcher }).submit({ digest: DIGEST, nonce: new Uint8Array(16) }))
      .rejects.toThrow('invalid_nonce');
    expect(fetcher).not.toHaveBeenCalled();
  });
});

describe('submission', () => {
  it('sends only the blinded digest, preserves D in .ots, and uses guarded fetch options', async () => {
    const fetcher = replying();
    const result = await createOtsAdapter({ calendars: [CALENDAR], fetch: fetcher }).submit(request());
    expect(result.status).toBe('pending');
    expect(result.errors).toEqual([]);
    const [url, options] = fetcher.mock.calls[0]!;
    expect(url).toBe(`${CALENDAR}/digest`);
    expect(options).toMatchObject({ method: 'POST', redirect: 'manual', credentials: 'omit', referrerPolicy: 'no-referrer' });
    expect(options!.body).toEqual(await hash(new Uint8Array([...DIGEST, ...NONCE])));
    expect(options!.body).not.toEqual(DIGEST);
    expect(inspectOtsProof(DIGEST, result.proof!)).toEqual({
      status: 'pending', pendingCalendars: [`${CALENDAR}/`], bitcoinHeights: [],
    });
  });

  it('reuses a persisted nonce and deduplicates equivalent configured URLs', async () => {
    const fetcher = replying();
    const adapter = createOtsAdapter({ calendars: [CALENDAR, `${CALENDAR}/`], fetch: fetcher });
    const input = request();
    const before = { digest: new Uint8Array(input.digest), nonce: new Uint8Array(input.nonce) };
    const first = await adapter.submit(input);
    const retry = await adapter.submit(input);
    expect(fetcher).toHaveBeenCalledTimes(2);
    expect(fetcher.mock.calls[0]![1]!.body).toEqual(fetcher.mock.calls[1]![1]!.body);
    expect(retry.proof).toEqual(first.proof);
    expect(input).toEqual(before);
  });

  it('returns a usable proof with partial failures, without disclosing underlying error text', async () => {
    const fetcher = vi.fn<typeof fetch>(async (url) => {
      if (url.toString().startsWith(SECOND)) throw new Error('sensitive internal error');
      return new Response(calendarBody());
    });
    const result = await createOtsAdapter({ calendars: [CALENDAR, SECOND], fetch: fetcher }).submit(request());
    expect(result.status).toBe('pending');
    expect(result.proof).not.toBeNull();
    expect(result.errors).toEqual([{ calendar: SECOND, code: 'request_failed' }]);
    expect(JSON.stringify(result.errors)).not.toContain('sensitive');
  });

  it('does not mistake an all-calendar outage for a successful submission', async () => {
    const fetcher = vi.fn<typeof fetch>(async () => { throw new Error('outage'); });
    const result = await createOtsAdapter({ calendars: [CALENDAR, SECOND], fetch: fetcher }).submit(request());
    expect(result).toEqual({ proof: null, status: 'unsubmitted', errors: [
      { calendar: CALENDAR, code: 'request_failed' }, { calendar: SECOND, code: 'request_failed' },
    ] });
  });

  it('merges independent calendar paths', async () => {
    const fetcher = vi.fn<typeof fetch>(async (url) => new Response(calendarBody([pending(new URL(url.toString()).origin)])));
    const result = await createOtsAdapter({ calendars: [CALENDAR, SECOND], fetch: fetcher }).submit(request());
    expect(result.errors).toEqual([]);
    expect(inspectOtsProof(DIGEST, result.proof!).pendingCalendars).toEqual([`${CALENDAR}/`, `${SECOND}/`]);
  });

  it('rejects malformed, empty and unsupported-only calendar proofs', async () => {
    for (const body of [new Uint8Array(), new Uint8Array([0xff]), calendarBody([{ type: 'litecoin', height: 1 }])]) {
      const fetcher = vi.fn<typeof fetch>(async () => new Response(body));
      const result = await createOtsAdapter({ calendars: [CALENDAR], fetch: fetcher }).submit(request());
      expect(result).toMatchObject({ proof: null, status: 'unsubmitted', errors: [{ code: 'invalid_proof' }] });
    }
  });

  it('rejects impossible operation sizes and Bitcoin attestations on a non-32-byte message', async () => {
    for (const body of [
      calendarBody([pending()], Array.from({ length: 8 }, () => ({ type: 'hexlify' }))),
      calendarBody([bitcoin()], [{ type: 'append', operand: new Uint8Array([1]) }]),
    ]) {
      const fetcher = vi.fn<typeof fetch>(async () => new Response(body));
      const result = await createOtsAdapter({ calendars: [CALENDAR], fetch: fetcher }).submit(request());
      expect(result).toMatchObject({ proof: null, status: 'unsubmitted', errors: [{ code: 'invalid_proof' }] });
    }
  });

  it('rejects a calendar response directing future upgrades outside the allowlist', async () => {
    const fetcher = replying([pending('https://untrusted.example')]);
    const result = await createOtsAdapter({ calendars: [CALENDAR], fetch: fetcher }).submit(request());
    expect(result).toMatchObject({ proof: null, status: 'unsubmitted', errors: [{ code: 'untrusted_calendar' }] });
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it('labels a synthetic Bitcoin attestation as present, NEVER verified', async () => {
    const fetcher = replying([bitcoin()]);
    const result = await createOtsAdapter({ calendars: [CALENDAR], fetch: fetcher }).submit(request());
    expect(result.status).toBe('bitcoin_attestation_present');
    expect(inspectOtsProof(DIGEST, result.proof!).bitcoinHeights).toEqual([123]);
    expect(result).not.toHaveProperty('verified');
    expect(result).not.toHaveProperty('timestamp');
  });
});

describe('HTTP bounds', () => {
  it.each([204, 206, 302, 404, 500])('rejects status %i without following a redirect', async (status) => {
    const fetcher = vi.fn<typeof fetch>(async () => new Response(null, { status }));
    const result = await createOtsAdapter({ calendars: [CALENDAR], fetch: fetcher }).submit(request());
    expect(result.errors).toEqual([{ calendar: CALENDAR, code: 'bad_response' }]);
    expect(result.proof).toBeNull();
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it('rejects a null response body and a declared oversized body', async () => {
    for (const response of [new Response(null), new Response(new Uint8Array([0]), { headers: { 'content-length': '10001' } })]) {
      const fetcher = vi.fn<typeof fetch>(async () => response);
      const result = await createOtsAdapter({ calendars: [CALENDAR], fetch: fetcher }).submit(request());
      expect(result.proof).toBeNull();
      expect(['bad_response', 'response_too_large']).toContain(result.errors[0]!.code);
    }
  });

  it('reports a 404 on an upgrade GET as not_found (waiting), keeping the proof', async () => {
    const fetcher = replying([pending()]);
    const adapter = createOtsAdapter({ calendars: [CALENDAR], fetch: fetcher });
    const submitted = await adapter.submit(request());
    fetcher.mockImplementation(async () => new Response(null, { status: 404 }));
    const result = await adapter.upgrade(DIGEST, submitted.proof!);
    expect(result.status).toBe('pending');
    expect(result.errors).toEqual([{ calendar: CALENDAR, code: 'not_found' }]);
    expect(result.proof).toEqual(submitted.proof);
  });

  it('reports a 404 on a submission POST as bad_response', async () => {
    const fetcher = vi.fn<typeof fetch>(async () => new Response(null, { status: 404 }));
    const result = await createOtsAdapter({ calendars: [CALENDAR], fetch: fetcher }).submit(request());
    expect(result.errors).toEqual([{ calendar: CALENDAR, code: 'bad_response' }]);
    expect(result.proof).toBeNull();
  });

  it('limits streamed bytes even without a trustworthy content-length and cancels the stream', async () => {
    const cancel = vi.fn();
    const fetcher = vi.fn<typeof fetch>(async () => new Response(new ReadableStream({
      start(controller) {
        controller.enqueue(new Uint8Array(6_000));
        controller.enqueue(new Uint8Array(6_000));
      },
      cancel,
    })));
    const result = await createOtsAdapter({ calendars: [CALENDAR], fetch: fetcher }).submit(request());
    expect(result.errors).toEqual([{ calendar: CALENDAR, code: 'response_too_large' }]);
    expect(cancel).toHaveBeenCalled();
  });

  it('bounds a stalled fetch even if the injected transport ignores abort', async () => {
    const fetcher = vi.fn<typeof fetch>(() => new Promise(() => {}));
    const result = await createOtsAdapter({ calendars: [CALENDAR], fetch: fetcher, timeoutMs: 10 }).submit(request());
    expect(result.errors).toEqual([{ calendar: CALENDAR, code: 'timeout' }]);
    expect(fetcher.mock.calls[0]![1]!.signal!.aborted).toBe(true);
  });

  it('applies the deadline to the body too, and releases a stalled stream', async () => {
    const cancel = vi.fn();
    const fetcher = vi.fn<typeof fetch>(async () => new Response(new ReadableStream({ cancel })));
    const result = await createOtsAdapter({ calendars: [CALENDAR], fetch: fetcher, timeoutMs: 10 }).submit(request());
    expect(result.errors).toEqual([{ calendar: CALENDAR, code: 'timeout' }]);
    expect(cancel).toHaveBeenCalled();
  });
});

describe('upgrade and inspection', () => {
  it('requests the message at the pending leaf, merges the response, and preserves original pending paths', async () => {
    const serverSuffix = new Uint8Array([9, 8, 7]);
    const fetcher = replying([pending()], [{ type: 'append', operand: serverSuffix }, { type: 'sha256' }]);
    const adapter = createOtsAdapter({ calendars: [CALENDAR], fetch: fetcher });
    const submitted = await adapter.submit(request());
    const original = new Uint8Array(submitted.proof!);
    fetcher.mockImplementation(async () => new Response(calendarBody([bitcoin(456)])));
    const result = await adapter.upgrade(DIGEST, original);
    const blinded = await hash(new Uint8Array([...DIGEST, ...NONCE]));
    const message = await hash(new Uint8Array([...blinded, ...serverSuffix]));
    expect(fetcher.mock.calls[1]![0]).toBe(`${CALENDAR}/timestamp/${hex(message)}`);
    expect(fetcher.mock.calls[1]![1]!.method).toBe('GET');
    expect(inspectOtsProof(DIGEST, result.proof!)).toEqual({
      status: 'bitcoin_attestation_present', pendingCalendars: [`${CALENDAR}/`], bitcoinHeights: [456],
    });
    expect(result.errors).toEqual([]);
    expect(original).toEqual(submitted.proof);
    expect(inspectOtsProof(DIGEST, original).status).toBe('pending');
    const retry = await adapter.upgrade(DIGEST, result.proof!);
    expect(retry.proof).toEqual(result.proof);
    expect(fetcher).toHaveBeenCalledTimes(3);
  });

  it('retains the original proof on network failure, malformed response and untrusted upgrade response', async () => {
    const original = new Uint8Array(write(timestamp([pending()])));
    for (const fetcher of [
      vi.fn<typeof fetch>(async () => { throw new Error('outage'); }),
      vi.fn<typeof fetch>(async () => new Response(new Uint8Array([0xff]))),
      replying([pending('https://untrusted.example')]),
    ]) {
      const result = await createOtsAdapter({ calendars: [CALENDAR], fetch: fetcher }).upgrade(DIGEST, original);
      expect(result.proof).toEqual(original);
      expect(result.status).toBe('pending');
      expect(result.errors.length).toBe(1);
    }
  });

  it('never follows untrusted URLs embedded in an imported proof', async () => {
    const fetcher = replying();
    const original = new Uint8Array(write(timestamp([pending('https://untrusted.example')])));
    const result = await createOtsAdapter({ calendars: [CALENDAR], fetch: fetcher }).upgrade(DIGEST, original);
    expect(fetcher).not.toHaveBeenCalled();
    expect(result.proof).toEqual(original);
    expect(result.errors).toEqual([{ calendar: 'https://untrusted.example/', code: 'untrusted_calendar' }]);
  });

  it('upgrades only allowed paths when an imported proof also contains an untrusted one', async () => {
    const fetcher = replying([bitcoin()]);
    const original = new Uint8Array(write(timestamp([pending(), pending('https://untrusted.example')])));
    const result = await createOtsAdapter({ calendars: [CALENDAR], fetch: fetcher }).upgrade(DIGEST, original);
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(result.status).toBe('bitcoin_attestation_present');
    expect(result.errors).toMatchObject([{ code: 'untrusted_calendar' }]);
    expect(inspectOtsProof(DIGEST, result.proof!).pendingCalendars).toHaveLength(2);
  });

  it('does no network work when there is no pending path', async () => {
    const fetcher = replying();
    const original = new Uint8Array(write(timestamp([bitcoin()])));
    const result = await createOtsAdapter({ calendars: [CALENDAR], fetch: fetcher }).upgrade(DIGEST, original);
    expect(result.proof).toEqual(original);
    expect(result.status).toBe('bitcoin_attestation_present');
    expect(result.errors).toEqual([]);
    expect(fetcher).not.toHaveBeenCalled();
  });

  it('rejects a digest mismatch before making requests', async () => {
    const fetcher = replying();
    const proof = new Uint8Array(write(timestamp([pending()])));
    const wrong = new Uint8Array(32).fill(0xff);
    expect(() => inspectOtsProof(wrong, proof)).toThrow('digest_mismatch');
    await expect(createOtsAdapter({ calendars: [CALENDAR], fetch: fetcher }).upgrade(wrong, proof)).rejects.toThrow('digest_mismatch');
    expect(fetcher).not.toHaveBeenCalled();
  });

  it('rejects truncated, oversized and excessively deep proofs', () => {
    const proof = new Uint8Array(write(timestamp([pending()])));
    const deep = timestamp([pending()], Array.from({ length: 129 }, () => ({ type: 'sha256' })));
    for (const bad of [proof.slice(0, -1), new Uint8Array(65_537), new Uint8Array(write(deep))]) {
      expect(() => inspectOtsProof(DIGEST, bad)).toThrow('invalid_proof');
    }
  });

  it('does not call Litecoin or unknown-only attestations Bitcoin verification', () => {
    const proof = new Uint8Array(write(timestamp([{ type: 'litecoin', height: 1 }])));
    expect(inspectOtsProof(DIGEST, proof)).toEqual({ status: 'no_supported_attestation', pendingCalendars: [], bitcoinHeights: [] });
  });

  it('reads and upgrades a deterministic fixture generated with official python-opentimestamps 0.5.0', async () => {
    // SHA-256(b'LegalPuente fictional interoperability fixture'), nonce = b'\x42' * 32.
    // Python: DetachedTimestampFile(OpSHA256(), Timestamp(digest)); append nonce, sha256,
    // then add PendingAttestation('https://calendar.example') and serialize.
    const digest = unhex('36c1b4ab61bfc53d07028cd2b1964284c26b4fced4ddd9f37ce5d749311da0ca');
    const proof = unhex('004f70656e54696d657374616d7073000050726f6f6600bf89e2e884e89294010836c1b4ab61bfc53d07028cd2b1964284c26b4fced4ddd9f37ce5d749311da0caf0204242424242424242424242424242424242424242424242424242424242424242080083dfe30d2ef90c8e191868747470733a2f2f63616c656e6461722e6578616d706c65');
    expect(inspectOtsProof(digest, proof).status).toBe('pending');
    const failed = await createOtsAdapter({ calendars: [CALENDAR], fetch: vi.fn<typeof fetch>(async () => { throw new Error('outage'); }) })
      .upgrade(digest, proof);
    // The SDK normalizes URLs during serialization. A failed upgrade must still preserve the
    // original bytes, including this fixture's calendar URI without a trailing slash.
    expect(failed.proof).toEqual(proof);
    const fetcher = replying([bitcoin()]);
    const result = await createOtsAdapter({ calendars: [CALENDAR], fetch: fetcher }).upgrade(digest, proof);
    const expected = await hash(new Uint8Array([...digest, ...new Uint8Array(32).fill(0x42)]));
    expect(fetcher.mock.calls[0]![0]).toBe(`${CALENDAR}/timestamp/${hex(expected)}`);
    expect(result.status).toBe('bitcoin_attestation_present');
  });
});
