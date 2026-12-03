/**
 * Staff authentication for the admin API. Cloudflare Access sits in front of the admin portal and signs every
 * request it lets through (`Cf-Access-Jwt-Assertion`); we verify that token ourselves so a misconfigured route
 * cannot expose case data. Without Access configured, every request is refused.
 */
import { createRemoteJWKSet, jwtVerify, type JWTVerifyGetKey } from 'jose';
import type { Env } from './env';

export type StaffIdentity = { ok: true; email: string } | { ok: false; reason: 'access_not_configured' | 'unauthenticated' };

const keySets = new Map<string, JWTVerifyGetKey>();

export async function authenticate(request: Request, env: Env): Promise<StaffIdentity> {
  const host = new URL(request.url).hostname;
  if (env.DEV_ADMIN_EMAIL && (host === 'localhost' || host === '127.0.0.1')) return { ok: true, email: env.DEV_ADMIN_EMAIL };
  if (!env.ACCESS_TEAM_DOMAIN || !env.ACCESS_AUD) return { ok: false, reason: 'access_not_configured' };

  const token = request.headers.get('cf-access-jwt-assertion');
  if (!token) return { ok: false, reason: 'unauthenticated' };
  const issuer = `https://${env.ACCESS_TEAM_DOMAIN}`;
  let keys = keySets.get(issuer);
  if (!keys) {
    keys = createRemoteJWKSet(new URL(`${issuer}/cdn-cgi/access/certs`));
    keySets.set(issuer, keys);
  }
  try {
    const { payload } = await jwtVerify(token, keys, { issuer, audience: env.ACCESS_AUD });
    return typeof payload.email === 'string' ? { ok: true, email: payload.email } : { ok: false, reason: 'unauthenticated' };
  } catch {
    return { ok: false, reason: 'unauthenticated' };
  }
}
