#!/usr/bin/env node
// Generates the organization's P-256 key pair used to seal identity sheets and evidence on the device.
// Public key  -> apps/pwa/src/org-key.json (committed, baked into the PWA build)
// Private key -> .secrets/<kid>.private.jwk.json (gitignored; share only through a secure channel)
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const publicPath = join(root, 'apps/pwa/src/org-key.json');
const force = process.argv.includes('--force');

if (existsSync(publicPath) && !force) {
  console.error(`${publicPath} exists. Re-run with --force to rotate keys (old submissions stay readable only with the old private key).`);
  process.exit(1);
}

const pair = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
const pub = await crypto.subtle.exportKey('jwk', pair.publicKey);
const priv = await crypto.subtle.exportKey('jwk', pair.privateKey);
const date = new Date().toISOString().slice(0, 10).replaceAll('-', '');
const kid = `lp-${date}-${crypto.randomUUID().slice(0, 8)}`;

mkdirSync(join(root, '.secrets'), { recursive: true });
const privatePath = join(root, '.secrets', `${kid}.private.jwk.json`);
writeFileSync(privatePath, JSON.stringify({ kid, jwk: priv }, null, 2) + '\n', { mode: 0o600 });
writeFileSync(publicPath, JSON.stringify({ kid, jwk: { kty: 'EC', crv: 'P-256', x: pub.x, y: pub.y } }, null, 2) + '\n');

console.log(`kid:     ${kid}`);
console.log(`public:  ${publicPath}`);
console.log(`private: ${privatePath}  (never commit; hand to the admin/backend team over Signal or a password manager)`);
