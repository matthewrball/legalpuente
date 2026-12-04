/**
 * HTTP surface of the brain: `GET /health`, `POST /search`. Only the staff portal's origins may call it from a
 * browser, and only through a loopback Host (blocks DNS-rebinding pages).
 */
import { BrainSearchRequestSchema } from '@legalpuente/schema';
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
  origins: Set<string>;
}

export function createHandler({ getIndex, embed, origins }: HandlerOptions): (request: Request) => Promise<Response> {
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
    if (route !== 'GET /health' && route !== 'POST /search') {
      return url.pathname === '/health' || url.pathname === '/search'
        ? json({ error: 'method not allowed' }, 405)
        : json({ error: 'not found' }, 404);
    }

    const index = getIndex();
    if (!index) return json({ error: 'index not built: run `pnpm --filter @legalpuente/brain run index`' }, 503);
    if (route === 'GET /health') return json(indexHealth(index));

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return json({ error: 'body must be JSON' }, 400);
    }
    const parsed = BrainSearchRequestSchema.safeParse(body);
    if (!parsed.success) {
      return json({ error: 'invalid search request', issues: parsed.error.issues.map((i) => `${i.path.join('.') || 'body'}: ${i.message}`) }, 400);
    }
    return json({ passages: await search(index, parsed.data, embed) });
  };
}
