/**
 * Places every downloaded catalogue file at `.data/library/<relative_file>`, verified by SHA-256.
 *
 *   bun src/fetch.ts [--from <dir>]
 *
 * Order per record: already present with the right hash → keep; local copy under `--from` (same relative path,
 * or any file with the same hash) → copy; public URL → download. Files whose hash does not match are never kept.
 */
import { copyFile, mkdir, readdir, rename, rm, stat } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import {
  FETCH_REPORT_PATH,
  type CatalogRecord,
  libraryPath,
  libraryRecords,
  readCatalog,
  sha256File,
} from './catalog';

const PARALLEL = 4;
const TIMEOUT_MS = 60_000;
const BROWSER_HEADERS = {
  'User-Agent':
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  Accept: 'application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,*/*;q=0.8',
  'Accept-Language': 'es-419,es;q=0.9,en;q=0.8',
};

type Via = 'present' | 'copied' | 'downloaded';
interface Ok {
  id: string;
  relativeFile: string;
  via: Via;
}
interface Missing {
  id: string;
  relativeFile: string;
  fileKind: string;
  url: string;
  reason: string;
}

async function hasHash(path: string, sha256: string): Promise<boolean> {
  const isFile = await stat(path).then(
    (s) => s.isFile(),
    () => false,
  );
  return isFile && (await sha256File(path)) === sha256;
}

async function* walk(dir: string): AsyncGenerator<string> {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) yield* walk(path);
    else if (entry.isFile()) yield path;
  }
}

/** Hash index of a local library copy, hashing only files whose size matches a file we still need. */
async function hashIndex(dir: string, wanted: CatalogRecord[]): Promise<Map<string, string>> {
  const sizes = new Set(wanted.map((r) => r.size_bytes));
  const bySha = new Map<string, string>();
  for await (const path of walk(dir)) {
    if (!sizes.has((await stat(path)).size)) continue;
    bySha.set(await sha256File(path), path);
  }
  return bySha;
}

/** Copies `source` to `dest` through a temp file, keeping it only if the hash matches. */
async function placeCopy(source: string, dest: string, sha256: string): Promise<boolean> {
  const part = `${dest}.part`;
  await mkdir(dirname(dest), { recursive: true });
  await copyFile(source, part);
  if ((await sha256File(part)) !== sha256) {
    await rm(part, { force: true });
    return false;
  }
  await rename(part, dest);
  return true;
}

async function download(url: string, dest: string, sha256: string): Promise<string | null> {
  let response: Response;
  try {
    response = await fetch(url, { headers: BROWSER_HEADERS, redirect: 'follow', signal: AbortSignal.timeout(TIMEOUT_MS) });
  } catch (error) {
    return `request failed: ${error instanceof Error ? error.message : String(error)}`;
  }
  if (response.status !== 200) {
    await response.body?.cancel();
    return `HTTP ${response.status}${response.status === 202 ? ' (bot challenge)' : ''}`;
  }
  let body: Uint8Array;
  try {
    body = new Uint8Array(await response.arrayBuffer());
  } catch (error) {
    return `download interrupted: ${error instanceof Error ? error.message : String(error)}`;
  }
  const actual = new Bun.CryptoHasher('sha256').update(body).digest('hex');
  if (actual !== sha256) {
    const type = response.headers.get('content-type') ?? 'unknown type';
    return `checksum mismatch (got ${body.byteLength} bytes, ${type})`;
  }
  const part = `${dest}.part`;
  await mkdir(dirname(dest), { recursive: true });
  await Bun.write(part, body);
  await rename(part, dest);
  return null;
}

/**
 * Public URLs to try, in order. UN Digital Library answers scripted downloads with a bot challenge (HTTP 202), so
 * UN documents also try the Official Document System, which serves the same files by symbol and language.
 */
function candidateUrls(record: CatalogRecord): string[] {
  const primary = record.downloaded_from || record.download_url;
  if (!primary) return [];
  const urls = [primary];
  if (new URL(primary).hostname === 'digitallibrary.un.org' && record.doc_symbol) {
    const language = (/-([A-Z]{2})\.pdf$/i.exec(primary)?.[1] ?? record.language).toLowerCase();
    urls.push(
      `https://documents.un.org/api/symbol/access?s=${encodeURIComponent(record.doc_symbol)}&l=${language}&t=pdf`,
    );
  }
  return urls;
}

async function pool<T>(items: T[], size: number, work: (item: T) => Promise<void>): Promise<void> {
  let next = 0;
  const runners = Array.from({ length: Math.min(size, items.length) }, async () => {
    while (next < items.length) await work(items[next++]!);
  });
  await Promise.all(runners);
}

async function main(): Promise<void> {
  const { values } = parseArgs({ options: { from: { type: 'string' } } });
  const from = values.from ? resolve(values.from) : null;
  const records = libraryRecords(await readCatalog());
  const ok: Ok[] = [];
  const missing: Missing[] = [];
  const started = performance.now();

  // 1. Already in place.
  const pending: CatalogRecord[] = [];
  for (const record of records) {
    if (await hasHash(libraryPath(record), record.sha256)) ok.push({ id: record.id, relativeFile: record.relative_file, via: 'present' });
    else pending.push(record);
  }
  console.log(`${records.length} library files catalogued, ${ok.length} already present, ${pending.length} to fetch`);

  // 2. Local copy of the library tree.
  let toDownload = pending;
  if (from && pending.length > 0) {
    toDownload = [];
    const unmatched: CatalogRecord[] = [];
    for (const record of pending) {
      const source = join(from, record.relative_file);
      if ((await hasHash(source, record.sha256)) && (await placeCopy(source, libraryPath(record), record.sha256))) {
        ok.push({ id: record.id, relativeFile: record.relative_file, via: 'copied' });
      } else unmatched.push(record);
    }
    const bySha = unmatched.length > 0 ? await hashIndex(from, unmatched) : new Map<string, string>();
    for (const record of unmatched) {
      const source = bySha.get(record.sha256);
      if (source && (await placeCopy(source, libraryPath(record), record.sha256))) {
        ok.push({ id: record.id, relativeFile: record.relative_file, via: 'copied' });
      } else toDownload.push(record);
    }
    console.log(`copied ${pending.length - toDownload.length} from ${from}`);
  }

  // 3. Public download.
  let done = 0;
  await pool(toDownload, PARALLEL, async (record) => {
    const urls = candidateUrls(record);
    const url = urls[0] ?? '';
    const failures: string[] = [];
    for (const candidate of urls) {
      const failure = await download(candidate, libraryPath(record), record.sha256);
      if (failure === null) break;
      failures.push(urls.length > 1 ? `${new URL(candidate).hostname}: ${failure}` : failure);
    }
    const reason = urls.length === 0 ? 'no public download URL' : failures.length === urls.length ? failures.join('; ') : null;
    done += 1;
    if (reason === null) ok.push({ id: record.id, relativeFile: record.relative_file, via: 'downloaded' });
    else missing.push({ id: record.id, relativeFile: record.relative_file, fileKind: record.file_kind, url, reason });
    console.log(`[${done}/${toDownload.length}] ${reason === null ? 'ok     ' : 'missing'} ${record.relative_file}${reason ? ` (${reason})` : ''}`);
  });

  ok.sort((a, b) => a.relativeFile.localeCompare(b.relativeFile));
  missing.sort((a, b) => a.relativeFile.localeCompare(b.relativeFile));
  await Bun.write(
    FETCH_REPORT_PATH,
    `${JSON.stringify({ generatedAt: new Date().toISOString(), total: records.length, ok, missing }, null, 2)}\n`,
  );

  const count = (via: Via) => ok.filter((o) => o.via === via).length;
  const reasons = new Map<string, number>();
  for (const m of missing) {
    const host = m.url ? new URL(m.url).hostname : 'no URL';
    const key = `${host}: ${m.reason.replace(/ \(got [^)]*\)/g, '')}`;
    reasons.set(key, (reasons.get(key) ?? 0) + 1);
  }
  console.log(
    `\n${ok.length}/${records.length} files in the library (present ${count('present')}, copied ${count('copied')}, downloaded ${count('downloaded')}); ${missing.length} missing, ${((performance.now() - started) / 1000).toFixed(1)} s`,
  );
  for (const [reason, n] of [...reasons].sort((a, b) => b[1] - a[1])) console.log(`  ${n.toString().padStart(3)} × ${reason}`);
  console.log(`report: ${FETCH_REPORT_PATH}`);
}

await main();
