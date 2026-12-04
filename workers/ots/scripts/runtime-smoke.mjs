// Fully local workerd/D1/R2 checks over the production Worker bundle. No Wrangler login, remote bindings,
// production keys, real calendars or Bitcoin node: every outbound request is intercepted below.
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import { build } from 'esbuild';
import { Miniflare, Response, convertV4MiniflareOptions } from 'miniflare';
import { newTree, write } from '@vitrified/typescript-opentimestamps';

const calendar = 'https://calendar.example';
const context = Buffer.from('legalpuente/batch/v1\0');
const sha = async (bytes) => Buffer.from(await crypto.subtle.digest('SHA-256', bytes));
const bundle = await build({
  entryPoints: [fileURLToPath(new URL('../src/index.ts', import.meta.url))],
  bundle: true, format: 'esm', platform: 'neutral', write: false, metafile: true,
});
assert.equal(Object.keys(bundle.metafile.inputs).some((p) => /node_modules\/(hono|jose|zod)\//.test(p)), false);
const script = bundle.outputFiles[0].text;
const configuration = await readFile(new URL('../wrangler.toml', import.meta.url), 'utf8');
const compatibilityDate = configuration.match(/^compatibility_date\s*=\s*"([^"]+)"/m)?.[1];
const compatibilityFlags = JSON.parse(configuration.match(/^compatibility_flags\s*=\s*(\[[\s\S]*?\])/m)?.[1] ?? '[]');
assert.ok(compatibilityDate, 'missing Worker compatibility date');
const migrationsDir = new URL('../../../packages/server/migrations/', import.meta.url);
const migrations = await Promise.all(
  (await readdir(migrationsDir)).filter((f) => /^\d+.*\.sql$/.test(f)).sort()
    .map((f) => readFile(new URL(f, migrationsDir), 'utf8')),
);

async function migrate(db) {
  // D1.exec splits on newlines; these repo migrations contain multiline statements and trigger bodies.
  // Apply each semicolon-terminated statement with prepare/run, keeping CREATE TRIGGER ... END intact.
  for (const migration of migrations) {
    let statement = '';
    for (const line of migration.split('\n')) {
      const sql = line.replace(/--.*$/, '').trim();
      if (!sql) continue;
      statement += `${sql}\n`;
      const trigger = /^CREATE TRIGGER\b/i.test(statement);
      if (sql.endsWith(';') && (!trigger || /^END;$/i.test(sql))) {
        await db.prepare(statement).run();
        statement = '';
      }
    }
    assert.equal(statement, '', 'migration contains an unterminated statement');
  }
}

async function signingKey() {
  const pair = await crypto.subtle.generateKey('Ed25519', true, ['sign', 'verify']);
  return { publicKey: pair.publicKey, secret: JSON.stringify({ kid: 'fictional-runtime-key', jwk: await crypto.subtle.exportKey('jwk', pair.privateKey) }) };
}

function calendarBody(leaves) {
  const timestamp = (values) => {
    const tree = newTree();
    for (const leaf of values) tree.leaves.add(leaf);
    return { version: 1, fileHash: { algorithm: 'sha256', value: new Uint8Array(32) }, tree };
  };
  return write(timestamp(leaves)).slice(write(timestamp([])).length);
}

async function runtime(bindings, fn) {
  const calls = [];
  let attestation = false;
  let redirect = false;
  const mf = new Miniflare(convertV4MiniflareOptions({
    name: 'fictional-ots-runtime', modules: true, script,
    compatibilityDate, compatibilityFlags,
    cf: false, d1Databases: ['DB'], r2Buckets: ['EVIDENCE'], bindings,
    outboundService: async (request) => {
      const url = new URL(request.url);
      assert.equal(url.origin, calendar, 'unexpected outbound destination');
      const body = Buffer.from(await request.arrayBuffer());
      calls.push({ method: request.method, url: request.url, body });
      if (request.method === 'POST') {
        assert.equal(url.pathname, '/digest');
        if (redirect) return new Response(null, { status: 302, headers: { location: 'https://untrusted.example/digest' } });
        return new Response(calendarBody([{ type: 'pending', url: new URL(calendar) }]));
      }
      assert.equal(request.method, 'GET');
      assert.ok(url.pathname.startsWith('/timestamp/'));
      return attestation
        ? new Response(calendarBody([{ type: 'bitcoin', height: 800_000 }]))
        : new Response(null, { status: 404 });
    },
  }));
  try {
    const db = await mf.getD1Database('DB');
    await migrate(db);
    const worker = await mf.getWorker();
    const scheduled = async (cron, day = 3) => {
      const result = await worker.scheduled({ cron, scheduledTime: Date.UTC(2026, 11, day, 4) });
      assert.equal(result.outcome, 'ok');
    };
    await fn({
      db, calls, scheduled, bucket: await mf.getR2Bucket('EVIDENCE'),
      attest: () => { attestation = true; }, redirect: () => { redirect = true; },
    });
  } finally {
    await mf.dispose();
  }
}

test('runtime: both unconfigured cron paths stay dark and write reason rows', { timeout: 30_000 }, async () => {
  await runtime({}, async ({ db, scheduled, calls }) => {
    await scheduled('0 * * * *');
    await scheduled('0 4 * * *');
    const rows = await db.prepare('SELECT reason FROM ots_runs ORDER BY reason').all();
    assert.deepEqual(rows.results, [{ reason: 'batch_signing_unavailable' }, { reason: 'ots_unavailable' }]);
    assert.equal((await db.prepare('SELECT COUNT(*) AS n FROM ots_batch_records').first()).n, 0);
    assert.equal((await db.prepare('SELECT COUNT(*) AS n FROM ots_batches').first()).n, 0);
    assert.equal(calls.length, 0);
  });
});

test('runtime: signs seeded leaves and an empty successor, stores proofs, upgrades only to an attestation claim', { timeout: 30_000 }, async () => {
  const key = await signingKey();
  await runtime({ OTS_BATCH_SIGNING: key.secret, OTS_CALENDARS: calendar }, async ({ db, scheduled, calls, bucket, attest }) => {
    const leaves = [];
    for (let index = 0; index < 2; index++) {
      const caseCode = `fictional-runtime-case-${index}`;
      const text = JSON.stringify({ ct: Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString('base64url') });
      const digest = (await sha(Buffer.from(text))).toString('hex');
      // A seeded manifest fixture, not a public intake/encryption test (those are in the server suite).
      const m = JSON.stringify({ caseCode, objects: ['testimony', 'consent'].map((role) => ({
        byteLength: Buffer.byteLength(text), objectId: role, role, sha256: digest,
      })), revision: 0, version: 1 });
      const leaf = await sha(Buffer.concat([Buffer.from([0]), Buffer.from(m)]));
      leaves.push(leaf);
      const at = '2026-12-03T03:59:00.000Z';
      await db.batch([
        db.prepare(`INSERT INTO cases (case_code, client_submission_id, received_at, schema_version, testimony,
          consent_signature, status, status_updated_at) VALUES (?, ?, ?, 3, ?, ?, 'new', ?)`)
          .bind(caseCode, crypto.randomUUID(), at, text, text, at),
        db.prepare('INSERT INTO case_manifests (case_code, revision, m, leaf, built_at) VALUES (?, 0, ?, ?, ?)')
          .bind(caseCode, m, leaf.toString('hex'), at),
      ]);
    }
    await scheduled('0 4 * * *');
    const record = await db.prepare('SELECT * FROM ots_batch_records').first();
    assert.equal(record.leaf_count, 2);
    assert.equal(record.root, (await sha(Buffer.concat([Buffer.from([1]), ...leaves]))).toString('hex'));
    assert.deepEqual((await db.prepare('SELECT batch_number, leaf_index FROM case_manifests ORDER BY id').all()).results,
      [{ batch_number: 1, leaf_index: 0 }, { batch_number: 1, leaf_index: 1 }]);
    const r = Buffer.from(record.r);
    const s = Buffer.from(record.s);
    assert.equal(s.length, 64);
    assert.equal(await crypto.subtle.verify('Ed25519', key.publicKey, s, Buffer.concat([context, r])), true);
    assert.equal(record.d, (await sha(Buffer.concat([r, s]))).toString('hex'));
    let ots = await db.prepare('SELECT * FROM ots_batches WHERE digest = ?').bind(record.d).first();
    assert.equal(ots.state, 'pending');
    assert.equal(ots.registered_by, 'worker:legalpuente-ots');
    assert.equal(Buffer.from(ots.nonce).length, 32);
    assert.deepEqual(calls[0].body, await sha(Buffer.concat([Buffer.from(record.d, 'hex'), Buffer.from(ots.nonce)])));
    const proof = await bucket.get(`ots/${ots.batch_id}.ots`);
    assert.ok(proof && (await proof.arrayBuffer()).byteLength > 0);

    await scheduled('0 4 * * *'); // duplicate slot is a complete no-op, including registration/nonce
    assert.equal((await db.prepare('SELECT COUNT(*) AS n FROM ots_batch_records').first()).n, 1);
    assert.equal(calls.length, 1);
    assert.equal((await db.prepare("SELECT COUNT(*) AS n FROM ots_runs WHERE reason = 'close_lost_race'").first()).n, 1);

    await scheduled('0 * * * *'); // 404 is waiting, never a failed verification or an attestation
    assert.equal((await db.prepare('SELECT state FROM ots_batches').first()).state, 'pending');
    assert.equal((await db.prepare('SELECT code FROM ots_attempts').first()).code, 'not_found');
    attest(); // synthetic presence fixture only — no Bitcoin verification takes place
    await scheduled('0 * * * *');
    ots = await db.prepare('SELECT * FROM ots_batches').first();
    assert.equal(ots.state, 'attested');
    const terminalCalls = calls.length;
    await scheduled('0 * * * *');
    assert.equal(calls.length, terminalCalls);
    assert.equal((await db.prepare('SELECT COUNT(*) AS n FROM audit').first()).n, 0);

    await scheduled('0 4 * * *', 4);
    const empty = await db.prepare('SELECT * FROM ots_batch_records WHERE batch_number = 2').first();
    assert.equal(empty.leaf_count, 0);
    assert.equal(empty.previous_d, record.d);
    assert.equal(empty.root, (await sha(Buffer.alloc(0))).toString('hex'));
    assert.equal(await crypto.subtle.verify('Ed25519', key.publicKey, Buffer.from(empty.s), Buffer.concat([context, Buffer.from(empty.r)])), true);
    assert.equal(empty.d, (await sha(Buffer.concat([Buffer.from(empty.r), Buffer.from(empty.s)]))).toString('hex'));
    assert.equal((await db.prepare('SELECT state FROM ots_batches WHERE digest = ?').bind(empty.d).first()).state, 'pending');
    await assert.rejects(db.prepare("UPDATE ots_batch_records SET r = '{}' WHERE batch_number = 1").run(), /append-only/);
    await assert.rejects(db.prepare('DELETE FROM ots_batch_records WHERE batch_number = 1').run(), /append-only/);
  });
});

test('runtime: calendar redirects are rejected without following them', { timeout: 30_000 }, async () => {
  const key = await signingKey();
  await runtime({ OTS_BATCH_SIGNING: key.secret, OTS_CALENDARS: calendar }, async ({ db, scheduled, calls, redirect }) => {
    redirect();
    await scheduled('0 4 * * *');
    assert.equal(calls.length, 1);
    assert.equal(calls[0].url, `${calendar}/digest`);
    assert.equal((await db.prepare('SELECT state FROM ots_batches').first()).state, 'registered');
    assert.equal((await db.prepare('SELECT code FROM ots_attempts').first()).code, 'bad_response');
    await scheduled('0 * * * *');
    assert.equal(calls.length, 1); // the hourly loop never submits the registered D
  });
});

test('runtime: a registry write failure rolls the signed close back in real D1', { timeout: 30_000 }, async () => {
  const key = await signingKey();
  await runtime({ OTS_BATCH_SIGNING: key.secret, OTS_CALENDARS: calendar }, async ({ db, scheduled, calls }) => {
    await db.prepare(`CREATE TRIGGER fictional_registration_outage BEFORE INSERT ON ots_batches
      BEGIN SELECT RAISE(ABORT, 'fictional_registration_outage'); END;`).run();
    await assert.rejects(scheduled('0 4 * * *'));
    assert.equal((await db.prepare('SELECT COUNT(*) AS n FROM ots_batch_records').first()).n, 0);
    assert.equal((await db.prepare('SELECT COUNT(*) AS n FROM ots_batches').first()).n, 0);
    assert.equal(calls.length, 0);
    await db.prepare('DROP TRIGGER fictional_registration_outage').run();
    await scheduled('0 4 * * *');
    assert.equal((await db.prepare('SELECT COUNT(*) AS n FROM ots_batch_records').first()).n, 1);
    assert.equal((await db.prepare('SELECT state FROM ots_batches').first()).state, 'pending');
  });
});
