import { newTree, type Timestamp, type Tree } from '@vitrified/typescript-opentimestamps';
import {
  copy32, decodeCalendarTree, decodeProof, encodeProof, equalBytes, inspectTimestamp, mergeTree, OtsError, pendingTargets,
  type OtsErrorCode, type OtsProofStatus,
} from './proof';
import { calendarUrl, requestCalendar } from './transport';

export { inspectOtsProof, OtsError, type OtsErrorCode, type OtsInspection, type OtsProofStatus } from './proof';

export interface OtsRequest {
  readonly digest: Uint8Array;
  /** Persist with the digest BEFORE submitting; reuse on retries. Not an encryption or signing key. */
  readonly nonce: Uint8Array;
}

export interface CalendarFailure {
  readonly calendar: string;
  readonly code: OtsErrorCode;
}

export interface OtsResult {
  /** Standard detached .ots bytes. Null only when no calendar response was accepted during submission. */
  readonly proof: Uint8Array | null;
  readonly status: OtsProofStatus | 'unsubmitted';
  /** Partial failures are returned alongside any usable proof, not silently treated as success. */
  readonly errors: readonly CalendarFailure[];
}

export interface OtsOptions {
  /** Caller-owned trust policy. All submission and upgrade URLs must match one of these exact bases. */
  readonly calendars: readonly string[];
  /** Deadline covers the request AND reading its body. Default: 10 seconds per request. */
  readonly timeoutMs?: number;
  readonly fetch?: typeof fetch;
}

export interface OtsAdapter {
  submit(request: OtsRequest): Promise<OtsResult>;
  upgrade(expectedDigest: Uint8Array, proof: Uint8Array): Promise<OtsResult>;
}

/** Does not contact a service. The caller can persist this request before the first network attempt. */
export function prepareOtsRequest(digest: Uint8Array): OtsRequest {
  return { digest: copy32(digest, 'invalid_digest'), nonce: crypto.getRandomValues(new Uint8Array(32)) };
}

export function createOtsAdapter(options: OtsOptions): OtsAdapter {
  const calendars = [...new Set(options.calendars.map(calendarUrl))];
  const timeoutMs = options.timeoutMs ?? 10_000;
  if (!calendars.length || calendars.length > 8 || !Number.isSafeInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > 60_000) {
    throw new OtsError('invalid_configuration');
  }
  const allowed = new Set(calendars);
  const fetcher = options.fetch ?? globalThis.fetch.bind(globalThis);
  const failure = (calendar: string, error: unknown): CalendarFailure => ({
    calendar,
    code: error instanceof OtsError ? error.code : 'request_failed',
  });

  function checkTree(tree: Tree, message: Uint8Array): void {
    const timestamp: Timestamp = { version: 1, fileHash: { algorithm: 'sha256', value: message }, tree };
    const inspection = inspectTimestamp(timestamp);
    if (inspection.status === 'no_supported_attestation') throw new OtsError('invalid_proof');
    for (const url of inspection.pendingCalendars) {
      if (!allowed.has(calendarUrl(url))) throw new OtsError('untrusted_calendar');
    }
  }

  return {
    async submit(request) {
      const digest = copy32(request.digest, 'invalid_digest');
      const nonce = copy32(request.nonce, 'invalid_nonce');
      const preimage = new Uint8Array([...digest, ...nonce]);
      const blinded = new Uint8Array(await crypto.subtle.digest('SHA-256', preimage));
      const accepted = newTree();
      const errors: CalendarFailure[] = [];
      const responses = await Promise.all(calendars.map(async (calendar) => {
        try {
          const body = await requestCalendar(fetcher, `${calendar}/digest`, timeoutMs, blinded);
          const tree = decodeCalendarTree(body, blinded.length);
          checkTree(tree, blinded);
          return { calendar, tree };
        } catch (error) {
          return { calendar, error };
        }
      }));
      let count = 0;
      for (const response of responses) {
        if ('tree' in response && response.tree) {
          mergeTree(accepted, response.tree);
          count++;
        } else {
          errors.push(failure(response.calendar, response.error));
        }
      }
      if (!count) return { proof: null, status: 'unsubmitted', errors };
      const root = newTree();
      const afterNonce = newTree();
      afterNonce.edges.add({ type: 'sha256' }, accepted);
      root.edges.add({ type: 'append', operand: nonce }, afterNonce);
      const timestamp: Timestamp = { version: 1, fileHash: { algorithm: 'sha256', value: digest }, tree: root };
      return { proof: encodeProof(digest, timestamp), status: inspectTimestamp(timestamp).status, errors };
    },

    async upgrade(expectedDigest, proof) {
      const digest = copy32(expectedDigest, 'invalid_digest');
      // Parsing makes a private copy of the tree: failed upgrades never mutate the caller's proof.
      const timestamp = decodeProof(digest, proof);
      const originalCanonical = encodeProof(digest, timestamp);
      const targets = await pendingTargets(timestamp);
      const errors: CalendarFailure[] = [];
      const requests = new Map<string, { calendar: string; response: Promise<Tree> }>();
      for (const target of targets) {
        let calendar: string;
        try {
          calendar = calendarUrl(target.url);
          if (!allowed.has(calendar)) throw new OtsError('untrusted_calendar');
        } catch {
          errors.push({ calendar: target.url, code: 'untrusted_calendar' });
          continue;
        }
        const hex = Array.from(target.message, (byte) => byte.toString(16).padStart(2, '0')).join('');
        const url = `${calendar}/timestamp/${hex}`;
        if (!requests.has(url)) {
          requests.set(url, {
            calendar,
            response: requestCalendar(fetcher, url, timeoutMs).then((body) => {
              const tree = decodeCalendarTree(body, target.message.length);
              checkTree(tree, target.message);
              return tree;
            }),
          });
        }
      }
      // Attach handlers immediately, including for requests that fail while other calendars are pending.
      const responses = new Map(await Promise.all([...requests].map(async ([url, request]) => {
        try {
          return [url, { tree: await request.response }] as const;
        } catch (error) {
          errors.push(failure(request.calendar, error));
          return [url, null] as const;
        }
      })));
      for (const target of targets) {
        const hex = Array.from(target.message, (byte) => byte.toString(16).padStart(2, '0')).join('');
        const url = `${target.url.replace(/\/$/, '')}/timestamp/${hex}`;
        const response = responses.get(url);
        if (response) mergeTree(target.parent, response.tree);
      }
      // Keep original pending paths even when an unverified Bitcoin attestation is returned. Presence
      // alone must not prevent later retries against other calendars or erase the earlier receipt.
      const upgraded = encodeProof(digest, timestamp);
      return {
        proof: equalBytes(originalCanonical, upgraded) ? new Uint8Array(proof) : upgraded,
        status: inspectTimestamp(timestamp).status,
        errors,
      };
    },
  };
}
