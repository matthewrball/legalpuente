/**
 * Client for the organization brain, served by services/brain on the staff member's own computer: retrieval over
 * the public documentary library, and embeddings for searching the open cases by meaning. Queries and case
 * passages go only to localhost; any other host is refused here (same rule as the local drafting model), and the
 * page CSP blocks it again.
 */
import {
  BrainEmbedRequestSchema,
  BrainEmbedResponseSchema,
  BrainHealthSchema,
  BrainSearchRequestSchema,
  BrainSearchResponseSchema,
  type BrainEmbedRequest,
  type BrainHealth,
  type BrainPassage,
  type BrainSearchRequest,
} from '@legalpuente/schema';
import { localEndpoint, LocalModelError } from '../draft/localModel';

export const DEFAULT_BRAIN_ENDPOINT = 'http://127.0.0.1:8100';

export type BrainErrorCode =
  | 'invalid_url'
  | 'not_local'
  /** Nothing answered: the service is not running, or it refused this page's origin (CORS). */
  | 'unreachable'
  /** The service runs but has no index yet (503). */
  | 'no_index'
  /** Something answered, but not with the brain contract (another service on that port?). */
  | 'invalid_response'
  /** The query was refused before sending (too short or too long). */
  | 'invalid_request'
  | 'http'
  | 'aborted';

export class BrainError extends Error {
  constructor(
    readonly code: BrainErrorCode,
    readonly status?: number,
    /** Short error text from the service, for the staff member. */
    readonly detail?: string,
  ) {
    super(code);
    this.name = 'BrainError';
  }
}

export const asBrainError = (error: unknown): BrainError =>
  error instanceof BrainError ? error : new BrainError('unreachable');

/** Parses the configured address; throws BrainError unless it is http(s) on this computer. No trailing slash. */
export function brainEndpoint(raw: string): string {
  try {
    return localEndpoint(raw);
  } catch (error) {
    if (error instanceof LocalModelError && (error.code === 'invalid_url' || error.code === 'not_local')) {
      throw new BrainError(error.code);
    }
    throw error;
  }
}

async function call(url: string, init: RequestInit): Promise<unknown> {
  let response: Response;
  try {
    response = await fetch(url, { ...init, credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store' });
  } catch {
    if (init.signal?.aborted) throw new BrainError('aborted');
    throw new BrainError('unreachable');
  }
  if (!response.ok) {
    const body = await response.text().catch(() => '');
    const detail = body.replace(/\s+/g, ' ').trim().slice(0, 300) || undefined;
    throw new BrainError(response.status === 503 ? 'no_index' : 'http', response.status, detail);
  }
  try {
    return await response.json();
  } catch {
    if (init.signal?.aborted) throw new BrainError('aborted');
    throw new BrainError('invalid_response');
  }
}

/** GET /health: index size, embedding model and the facets for the filters. */
export async function brainHealth(endpoint: string, signal?: AbortSignal): Promise<BrainHealth> {
  const base = brainEndpoint(endpoint);
  const parsed = BrainHealthSchema.safeParse(await call(`${base}/health`, { method: 'GET', signal }));
  if (!parsed.success) throw new BrainError('invalid_response');
  return parsed.data;
}

/** POST /search: the best passages for a query, with their documents and pages. */
export async function brainSearch(endpoint: string, request: BrainSearchRequest, signal?: AbortSignal): Promise<BrainPassage[]> {
  const base = brainEndpoint(endpoint);
  const body = BrainSearchRequestSchema.safeParse(request);
  if (!body.success) throw new BrainError('invalid_request');
  const parsed = BrainSearchResponseSchema.safeParse(
    await call(`${base}/search`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body.data),
      signal,
    }),
  );
  if (!parsed.success) throw new BrainError('invalid_response');
  return parsed.data.passages;
}

/**
 * POST /embed: L2-normalized vectors for `texts`, one row of `dims` per text. The brain keeps nothing; the
 * vectors live only where the caller keeps them.
 */
export async function brainEmbed(
  endpoint: string,
  request: BrainEmbedRequest,
  signal?: AbortSignal,
): Promise<{ dims: number; vectors: Float32Array }> {
  const base = brainEndpoint(endpoint);
  const body = BrainEmbedRequestSchema.safeParse(request);
  if (!body.success) throw new BrainError('invalid_request');
  const parsed = BrainEmbedResponseSchema.safeParse(
    await call(`${base}/embed`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body.data),
      signal,
    }),
  );
  if (!parsed.success) throw new BrainError('invalid_response');
  let bytes: Uint8Array;
  try {
    bytes = Uint8Array.from(atob(parsed.data.vectors), (c) => c.charCodeAt(0));
  } catch {
    throw new BrainError('invalid_response');
  }
  if (bytes.byteLength !== body.data.texts.length * parsed.data.dims * 4) throw new BrainError('invalid_response');
  return { dims: parsed.data.dims, vectors: new Float32Array(bytes.buffer) };
}
