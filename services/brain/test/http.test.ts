import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { allowedOrigins, createHandler } from '../src/http';
import type { LoadedIndex } from '../src/store';
import { buildFixture, fakeEmbed } from './fixture';

let index: LoadedIndex;
let cleanup: () => void;
beforeAll(async () => ({ index, cleanup } = await buildFixture()));
afterAll(() => cleanup());

const PORTAL = 'https://legalpuente-admin.pages.dev';
const handler = (getIndex: () => LoadedIndex | null = () => index, origins = allowedOrigins('')) =>
  createHandler({ getIndex, embed: fakeEmbed, origins });
const call = (path: string, init: RequestInit = {}, h = handler()) => h(new Request(`http://127.0.0.1:8100${path}`, init));
const searchInit = (body: unknown, origin = PORTAL): RequestInit => ({
  method: 'POST',
  headers: { Origin: origin, 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
});

describe('CORS', () => {
  test('rejects unknown origins without CORS headers', async () => {
    const response = await call('/search', searchInit({ query: 'chipote' }, 'https://evil.example'));
    expect(response.status).toBe(403);
    expect(response.headers.get('access-control-allow-origin')).toBeNull();
    const preflight = await call('/search', { method: 'OPTIONS', headers: { Origin: 'https://evil.example', 'Access-Control-Request-Method': 'POST' } });
    expect(preflight.status).toBe(403);
  });

  test('answers the portal preflight, including private network access', async () => {
    const response = await call('/search', {
      method: 'OPTIONS',
      headers: { Origin: PORTAL, 'Access-Control-Request-Method': 'POST', 'Access-Control-Request-Private-Network': 'true' },
    });
    expect(response.status).toBe(204);
    expect(response.headers.get('access-control-allow-origin')).toBe(PORTAL);
    expect(response.headers.get('access-control-allow-private-network')).toBe('true');
  });

  test('accepts extra origins from BRAIN_ORIGINS', async () => {
    const h = handler(undefined, allowedOrigins('http://localhost:3000, https://staff.example/'));
    const response = await call('/health', { headers: { Origin: 'https://staff.example' } }, h);
    expect(response.status).toBe(200);
    expect(response.headers.get('access-control-allow-origin')).toBe('https://staff.example');
  });

  test('rejects non-loopback Host headers (DNS rebinding)', async () => {
    const response = await call('/health', { headers: { Host: 'attacker.example:8100' } });
    expect(response.status).toBe(403);
  });
});

describe('routes', () => {
  test('health reports the index facets', async () => {
    const body = await (await call('/health')).json();
    expect(body).toMatchObject({ documents: 4, model: 'fake-model', years: [2023, 2022, 2021, 2018] });
    expect(body.sections).toContain('Precautionary measures');
  });

  test('search returns passages for the portal', async () => {
    const response = await call('/search', searchInit({ query: 'tortura chipote', k: 2 }));
    expect(response.status).toBe(200);
    expect(response.headers.get('access-control-allow-origin')).toBe(PORTAL);
    const { passages } = await response.json();
    expect(passages).toHaveLength(2);
  });

  test('400 on invalid bodies, 503 without an index', async () => {
    expect((await call('/search', searchInit({ query: 'x' }))).status).toBe(400);
    expect((await call('/search', searchInit({ query: 'chipote', k: 99 }))).status).toBe(400);
    expect((await call('/search', { method: 'POST', body: '{not json' })).status).toBe(400);
    expect((await call('/health', {}, handler(() => null))).status).toBe(503);
  });
});
