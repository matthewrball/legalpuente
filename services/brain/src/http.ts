/**
 * HTTP surface of the brain: `GET /health`, `POST /search`, `POST /embed`. Only the staff portal's origins may
 * call it from a browser, and only through a loopback Host (blocks DNS-rebinding pages). `/embed` turns texts
 * (passages of decrypted cases, for searching them by meaning in the portal) into vectors and keeps nothing:
 * no storage, no logging, no cache.
 */
import { BrainEmbedRequestSchema, BrainSearchRequestSchema } from '@legalpuente/schema';
import { type EmbedQuery, indexHealth, search } from './search';
import type { LoadedIndex } from './store';

export const DEFAULT_ORIGINS = ['https://legalpuente-admin.pages.dev', 'http://localhost:5174', 'http://localhost:8789'];
const LOOPBACK_HOSTS = new Set(['127.0.0.1', 'localhost', '[::1]']);

/** Default portal origins plus any listed (comma-separated) in `BRAIN_ORIGINS`. */
export function allowedOrigins(extra = process.env.BRAIN_ORIGINS ?? ''): Set<string> {
  const listed = extra
    .split(',')
    .map((o) => o.trim().replace(/\/+$/, ''))
    .filter(Boolean);
  return new Set([...DEFAULT_ORIGINS, ...listed]);
}

export interface HandlerOptions {
  /** The current index, or null when it has not been built yet. */
  getIndex: () => LoadedIndex | null;
  embed: EmbedQuery;
  /** Passages, row-major `texts.length × dims`, L2-normalized. */
  embedPassages: (texts: string[]) => Promise<Float32Array>;
  origins: Set<string>;
}

export function createHandler({ getIndex, embed, embedPassages, origins }: HandlerOptions): (request: Request) => Promise<Response> {
  return async (request) => {
    const origin = request.headers.get('origin');
    const json = (body: unknown, status = 200) => {
      const headers: Record<string, string> = { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' };
      if (origin) Object.assign(headers, { 'Access-Control-Allow-Origin': origin, Vary: 'Origin' });
      return new Response(JSON.stringify(body), { status, headers });
    };

    const url = new URL(request.url);
    const host = request.headers.get('host')?.replace(/:\d+$/, '') ?? url.hostname;
    if (!LOOPBACK_HOSTS.has(host)) return new Response('Forbidden host', { status: 403 });
    if (origin && !origins.has(origin)) return new Response('Origin not allowed', { status: 403 });

    if (request.method === 'OPTIONS') {
      const headers: Record<string, string> = {
        'Access-Control-Allow-Origin': origin ?? '*',
        'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type',
        'Access-Control-Max-Age': '600',
        Vary: 'Origin',
      };
      if (request.headers.get('access-control-request-private-network') === 'true') {
        headers['Access-Control-Allow-Private-Network'] = 'true';
      }
      return new Response(null, { status: 204, headers });
    }

    const route = `${request.method} ${url.pathname}`;
    if (route !== 'GET /health' && route !== 'POST /search' && route !== 'POST /embed') {
      return url.pathname === '/health' || url.pathname === '/search' || url.pathname === '/embed'
        ? json({ error: 'method not allowed' }, 405)
        : json({ error: 'not found' }, 404);
    }

    const readBody = async (): Promise<{ body: unknown } | Response> => {
      try {
        return { body: await request.json() };
      } catch {
        return json({ error: 'body must be JSON' }, 400);
      }
    };
    const issues = (error: { issues: { path: PropertyKey[]; message: string }[] }) =>
      error.issues.map((i) => `${i.path.join('.') || 'body'}: ${i.message}`);

    // Embeddings need the model, not the index.
    if (route === 'POST /embed') {
      const read = await readBody();
      if (read instanceof Response) return read;
      const parsed = BrainEmbedRequestSchema.safeParse(read.body);
      if (!parsed.success) return json({ error: 'invalid embed request', issues: issues(parsed.error) }, 400);
      const { kind, texts } = parsed.data;
      const vectors = kind === 'passage' ? await embedPassages(texts) : concat(await Promise.all(texts.map((t) => embed(t))));
      const dims = vectors.length / texts.length;
      return json({ dims, vectors: Buffer.from(vectors.buffer, vectors.byteOffset, vectors.byteLength).toString('base64') });
    }

    const index = getIndex();
    if (!index) return json({ error: 'index not built: run `pnpm --filter @legalpuente/brain run index`' }, 503);
    if (route === 'GET /health') return json(indexHealth(index));

    const read = await readBody();
    if (read instanceof Response) return read;
    const parsed = BrainSearchRequestSchema.safeParse(read.body);
    if (!parsed.success) return json({ error: 'invalid search request', issues: issues(parsed.error) }, 400);
    return json({ passages: await search(index, parsed.data, embed) });
  };
}

function concat(parts: Float32Array[]): Float32Array {
  const out = new Float32Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}
