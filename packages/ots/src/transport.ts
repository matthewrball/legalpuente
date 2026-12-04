import { OtsError } from './proof';

const MAX_CALENDAR_RESPONSE_BYTES = 10_000;

/** An exact HTTPS base URL, never a wildcard or an URL taken on trust from a proof. */
export function calendarUrl(value: string): string {
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash) throw new Error();
    return url.href.replace(/\/$/, '');
  } catch {
    throw new OtsError('invalid_configuration');
  }
}

export async function requestCalendar(
  fetcher: typeof fetch,
  url: string,
  timeoutMs: number,
  body?: Uint8Array<ArrayBuffer>,
): Promise<Uint8Array> {
  const controller = new AbortController();
  let reader: ReadableStreamDefaultReader<Uint8Array> | undefined;
  let responseBody: ReadableStream<Uint8Array> | null | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const deadline = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      reject(new OtsError('timeout'));
      controller.abort();
    }, timeoutMs);
  });
  const read = async () => {
    const response = await fetcher(url, {
      method: body ? 'POST' : 'GET',
      headers: { accept: 'application/vnd.opentimestamps.v1', ...(body ? { 'content-type': 'application/octet-stream' } : {}) },
      body,
      credentials: 'omit',
      // workerd supports manual without an extra compatibility flag. Never follow a calendar redirect:
      // the non-200 response is rejected below, before a request can leave the configured allowlist.
      redirect: 'manual',
      referrerPolicy: 'no-referrer',
      signal: controller.signal,
    });
    responseBody = response.body;
    if (controller.signal.aborted) {
      if (responseBody) void responseBody.cancel().catch(() => {});
      throw new OtsError('timeout');
    }
    if (response.status === 404 && !body) {
      // On an upgrade GET, calendars answer 404 while the commitment still waits on Bitcoin: that is
      // waiting, not failure. The caller records it as a row and keeps its normal retry rhythm.
      if (responseBody) void responseBody.cancel().catch(() => {});
      throw new OtsError('not_found');
    }
    if (response.status !== 200 || !response.body || response.redirected) throw new OtsError('bad_response');
    const length = response.headers.get('content-length');
    if (length && Number(length) > MAX_CALENDAR_RESPONSE_BYTES) throw new OtsError('response_too_large');
    reader = response.body.getReader();
    const chunks: Uint8Array[] = [];
    let size = 0;
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        size += value.byteLength;
        if (size > MAX_CALENDAR_RESPONSE_BYTES) throw new OtsError('response_too_large');
        chunks.push(value);
      }
    } finally {
      void reader.cancel().catch(() => {});
      reader.releaseLock();
    }
    const bytes = new Uint8Array(size);
    let offset = 0;
    for (const chunk of chunks) {
      bytes.set(chunk, offset);
      offset += chunk.length;
    }
    return bytes;
  };
  try {
    return await Promise.race([read(), deadline]);
  } catch (error) {
    throw error instanceof OtsError ? error : new OtsError('request_failed');
  } finally {
    clearTimeout(timer);
    controller.abort();
    // Also release a stalled injected stream; not every custom fetch implementation propagates abort.
    if (reader) void reader.cancel().catch(() => {});
    else if (responseBody) void responseBody.cancel().catch(() => {});
  }
}
