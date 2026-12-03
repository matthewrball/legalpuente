#!/usr/bin/env node
// Generates the organization's two P-256 key pairs used to seal data on the device:
//   testimony: testimony payload + evidence files (reviewers and the AI pipeline hold this one)
//   identity:  consent signatures + identity sheets (held by as few people as possible)
// Public keys  -> apps/pwa/src/org-keys.json (committed, baked into the PWA build)
// Private keys -> .secrets/<kid>.private.jwk.json (gitignored; share only through a secure channel)
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const publicPath = join(root, 'apps/pwa/src/org-keys.json');
const force = process.argv.includes('--force');

if (existsSync(publicPath) && !force) {
  console.error(`${publicPath} exists. Re-run with --force to rotate keys (old submissions stay readable only with the old private keys).`);
  process.exit(1);
}

mkdirSync(join(root, '.secrets'), { recursive: true });
const date = new Date().toISOString().slice(0, 10).replaceAll('-', '');
const keys = {};

for (const role of ['testimony', 'identity']) {
  const pair = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
  const pub = await crypto.subtle.exportKey('jwk', pair.publicKey);
  const priv = await crypto.subtle.exportKey('jwk', pair.privateKey);
  const kid = `lp-${role}-${date}-${crypto.randomUUID().slice(0, 8)}`;
  const privatePath = join(root, '.secrets', `${kid}.private.jwk.json`);
  writeFileSync(privatePath, JSON.stringify({ kid, role, jwk: priv }, null, 2) + '\n', { mode: 0o600 });
  keys[role] = { kid, jwk: { kty: 'EC', crv: 'P-256', x: pub.x, y: pub.y } };
  console.log(`${role.padEnd(9)} kid ${kid}\n          private: ${privatePath}`);
}

writeFileSync(publicPath, JSON.stringify(keys, null, 2) + '\n');
console.log(`public keys: ${publicPath}`);
console.log('Never commit private keys. Give the testimony key to reviewers; keep the identity key with as few people as possible.');
