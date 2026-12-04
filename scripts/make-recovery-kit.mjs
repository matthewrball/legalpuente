// Packs the organization's private keys into one encrypted recovery kit, the only copy kept outside passkeys.
//
//   node scripts/make-recovery-kit.mjs .secrets/lp-testimony-….private.jwk.json .secrets/lp-identity-….private.jwk.json
//
// Creates a new directory .secrets/recovery-kit-<date>-<random>/ (mode 700) holding the kit
// (legalpuente-recovery-kit.lpkit) and, separately, a random passphrase (passphrase.txt, mode 600; never printed,
// so it stays out of terminal logs). Every run gets its own directory and never overwrites an earlier kit.
// Store both in the organization's password manager, then delete the directory and the key files from this computer.
// The staff portal opens the kit at #/recovery (passphrase + file) only when no key holder can unlock with their
// passkey.
// Format: AES-256-GCM under PBKDF2-SHA256(passphrase), AAD "legalpuente-recovery-kit/v1".
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const files = process.argv.slice(2);
if (files.length === 0) {
  console.error('usage: node scripts/make-recovery-kit.mjs <private key file>...');
  process.exit(1);
}
const keys = files.map((f) => JSON.parse(readFileSync(f, 'utf8')));
for (const k of keys) {
  if (!k.kid || !['testimony', 'identity'].includes(k.role) || !k.jwk?.d) throw new Error(`not a private key file: ${k.kid ?? '?'}`);
}

const CROCKFORD = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
const random = crypto.getRandomValues(new Uint8Array(30));
const passphrase = Array.from(random, (b) => CROCKFORD[b & 31])
  .join('')
  .match(/.{5}/g)
  .join('-');

const b64url = (bytes) => Buffer.from(bytes).toString('base64url');
const salt = crypto.getRandomValues(new Uint8Array(16));
const iv = crypto.getRandomValues(new Uint8Array(12));
const iterations = 600_000;
const material = await crypto.subtle.importKey('raw', new TextEncoder().encode(passphrase), 'PBKDF2', false, ['deriveKey']);
const aes = await crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations }, material, { name: 'AES-GCM', length: 256 }, false, ['encrypt']);
const ct = await crypto.subtle.encrypt(
  { name: 'AES-GCM', iv, additionalData: new TextEncoder().encode('legalpuente-recovery-kit/v1') },
  aes,
  new TextEncoder().encode(JSON.stringify({ keys })),
);

const kit = { format: 'legalpuente-recovery-kit', v: 1, kdf: { name: 'PBKDF2-SHA256', iterations, salt: b64url(salt) }, iv: b64url(iv), ct: b64url(new Uint8Array(ct)) };
const date = new Date().toISOString().slice(0, 10).replaceAll('-', '');
const secrets = join(process.cwd(), '.secrets');
mkdirSync(secrets, { recursive: true, mode: 0o700 });
const dir = mkdtempSync(join(secrets, `recovery-kit-${date}-`));
const kitPath = join(dir, 'legalpuente-recovery-kit.lpkit');
const passPath = join(dir, 'passphrase.txt');
writeFileSync(kitPath, JSON.stringify(kit, null, 2) + '\n', { mode: 0o600, flag: 'wx' });
writeFileSync(passPath, passphrase + '\n', { mode: 0o600, flag: 'wx' });
console.log(`kit: ${kitPath}\npassphrase: ${passPath}\nkeys: ${keys.map((k) => k.kid).join(', ')}`);
