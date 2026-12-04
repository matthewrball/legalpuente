#!/usr/bin/env node
// Generates the daily close's Ed25519 custodian key (A3): the key that signs each batch record R, so that
// D = H(R || s) commits to the record and its signature together (docs/evidence-verifiability.md).
//   OTS_BATCH_SIGNING secret -> .secrets/<kid>.batch-signing.secret.json (gitignored): the exact JSON to set
//                               as the Worker secret {"kid": ..., "jwk": <private Ed25519 JWK>}
//   custodian public key     -> .secrets/<kid>.batch-signing.public.json (gitignored): what verifiers need
//                               (with the kid) to check a batch record's signature
// Rotation is a new key and a new kid: run this again, set the new secret on the Worker, and record the old
// and new kids together in the custodian records. Old records keep the keyId that actually signed them.
//
// This script writes neither file into the repo (org-keys.json is for the phone's sealing keys). Where the
// public key lives is the organization's key-custody decision (the proposal's open decision 1): it is
// published per kid under apps/pwa/public/keys/batch-signing/, and the custodian keeps an independent copy
// (docs/admin.md, "The signing key"). Never commit anything in .secrets/.
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const secrets = join(root, '.secrets');
mkdirSync(secrets, { recursive: true });

const pair = await crypto.subtle.generateKey({ name: 'Ed25519' }, true, ['sign', 'verify']);
const priv = await crypto.subtle.exportKey('jwk', pair.privateKey);
const pub = await crypto.subtle.exportKey('jwk', pair.publicKey);
const date = new Date().toISOString().slice(0, 10).replaceAll('-', '');
const kid = `lp-batch-${date}-${crypto.randomUUID().slice(0, 8)}`;

const secretPath = join(secrets, `${kid}.batch-signing.secret.json`);
writeFileSync(secretPath, JSON.stringify({ kid, jwk: priv }, null, 2) + '\n', { mode: 0o600 });
const publicPath = join(secrets, `${kid}.batch-signing.public.json`);
writeFileSync(publicPath, JSON.stringify({ kid, jwk: pub }, null, 2) + '\n', { mode: 0o600 });

console.log(`kid ${kid}`);
console.log(`Worker secret (set it, or nothing closes):`);
console.log(`  npx wrangler@4 secret put OTS_BATCH_SIGNING --name legalpuente-ots < ${secretPath}`);
console.log(`custodian public key (retain independently, give to verifiers): ${publicPath}`);
if (existsSync(secretPath) && process.argv.includes('--check')) {
  console.log('Nothing else to do: .secrets/ is gitignored, so neither file can be committed by accident.');
}
console.log('Never commit private keys. Until OTS_BATCH_SIGNING is set on the Worker, every daily close records');
console.log("one ots_runs row with reason 'batch_signing_unavailable' and nothing is closed (nothing anchors).");
