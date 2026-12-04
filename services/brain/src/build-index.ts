/**
 * Builds `.data/brain.sqlite` from the library files present on disk: `bun src/build-index.ts`.
 * PDF text per page with poppler's pdftotext, Word text with macOS textutil; cleaned, chunked within page
 * boundaries, embedded locally and written atomically.
 */
import { stat } from 'node:fs/promises';
import { INDEX_PATH, type CatalogRecord, libraryPath, libraryRecords, readCatalog } from './catalog';
import { MODEL_ID, loadEmbedder } from './embed';
import { type IndexChunk, type IndexDocument, readEmbeddingCache, writeIndex } from './store';
import { chunkPage, cleanPages } from './text';

const EXTRACT_PARALLEL = 6;
const EMBED_BATCH = 32;

async function run(command: string[]): Promise<string> {
  const proc = Bun.spawn(command, { stdout: 'pipe', stderr: 'pipe' });
  const [out, err, code] = await Promise.all([new Response(proc.stdout).text(), new Response(proc.stderr).text(), proc.exited]);
  if (code !== 0) throw new Error(`${command[0]} exited ${code}: ${err.trim().slice(0, 300)}`);
  return out;
}

/** Raw text per page; `page` is null for Word documents (no fixed pagination). */
async function extract(record: CatalogRecord, path: string): Promise<{ page: number | null; text: string }[]> {
  if (record.format === 'DOCX') {
    return [{ page: null, text: await run(['textutil', '-convert', 'txt', '-stdout', path]) }];
  }
  const pages = (await run(['pdftotext', '-layout', '-enc', 'UTF-8', path, '-'])).split('\f');
  if (pages.at(-1)?.trim() === '') pages.pop();
  return pages.map((text, i) => ({ page: i + 1, text }));
}

function toDocument(r: CatalogRecord): IndexDocument {
  return {
    id: r.id,
    title: r.title,
    organization: r.organization,
    section: r.section,
    documentType: r.document_type,
    docSymbol: r.doc_symbol ?? '',
    language: r.language,
    referenceYear: r.reference_year ?? null,
    publicationDate: r.publication_date ?? '',
    sourceUrl: r.source_url ?? '',
    downloadUrl: r.download_url ?? '',
    format: r.format,
    fileKind: r.file_kind,
    relativeFile: r.relative_file,
    pages: r.pages ?? null,
    topics: Array.isArray(r.topics) ? r.topics.join('; ') : (r.topics ?? ''),
  };
}

async function main(): Promise<void> {
  const started = performance.now();
  const elapsed = () => `${((performance.now() - started) / 1000).toFixed(1)} s`;
  const catalogued = libraryRecords(await readCatalog());
  const present: CatalogRecord[] = [];
  for (const record of catalogued) {
    if (await stat(libraryPath(record)).then((s) => s.isFile(), () => false)) present.push(record);
  }
  console.log(`${present.length}/${catalogued.length} library files present; extracting text…`);
  if (present.length === 0) throw new Error('No library files: run `pnpm --filter @legalpuente/brain run fetch` first');

  // 1. Extract, clean and chunk.
  const perDocument: IndexChunk[][] = new Array(present.length);
  const failed: string[] = [];
  let pageCount = 0;
  let next = 0;
  let extracted = 0;
  await Promise.all(
    Array.from({ length: EXTRACT_PARALLEL }, async () => {
      while (next < present.length) {
        const i = next++;
        const record = present[i]!;
        try {
          const raw = await extract(record, libraryPath(record));
          const cleaned = cleanPages(raw.map((p) => p.text));
          pageCount += raw.length;
          perDocument[i] = raw.flatMap(({ page }, p) =>
            chunkPage(cleaned[p]!).map((text, n) => ({ id: `${record.id}:${page ?? 'doc'}:${n}`, docId: record.id, page, text })),
          );
        } catch (error) {
          failed.push(`${record.relative_file}: ${error instanceof Error ? error.message : String(error)}`);
          perDocument[i] = [];
        }
        extracted += 1;
        if (extracted % 25 === 0 || extracted === present.length) {
          console.log(`  extracted ${extracted}/${present.length} (${elapsed()})`);
        }
      }
    }),
  );
  const empty = present.filter((_, i) => perDocument[i]!.length === 0).map((r) => r.relative_file);
  const indexed = present.filter((_, i) => perDocument[i]!.length > 0);
  const chunks = perDocument.flat();
  console.log(`${pageCount} pages → ${chunks.length} passages from ${indexed.length} documents (${elapsed()})`);
  for (const f of failed) console.warn(`  extraction failed: ${f}`);
  for (const f of empty) if (!failed.some((x) => x.startsWith(f))) console.warn(`  no text (scanned?): ${f}`);

  const indexedIds = new Set(indexed.map((r) => r.id));
  const documents = present.filter((r) => indexedIds.has(r.id)).map(toDocument);

  // 2. Embed, shortest first so each batch pads little. Passages unchanged since the last build reuse its vectors.
  const embedder = await loadEmbedder();
  const { dims } = embedder;
  console.log(`model ${MODEL_ID} ready (${dims} dims, ${elapsed()}); embedding…`);
  const embeddings = new Float32Array(chunks.length * dims);
  const embeddingBytes = new Uint8Array(embeddings.buffer);
  const cache = readEmbeddingCache(INDEX_PATH, MODEL_ID, dims);
  const order: number[] = [];
  chunks.forEach((chunk, i) => {
    const cached = cache?.get(chunk.text);
    if (cached) embeddingBytes.set(cached, i * dims * 4);
    else order.push(i);
  });
  if (cache) console.log(`  reusing ${chunks.length - order.length} embeddings from the previous index`);
  order.sort((a, b) => chunks[a]!.text.length - chunks[b]!.text.length);
  const embedStarted = performance.now();
  for (let b = 0; b < order.length; b += EMBED_BATCH) {
    const batch = order.slice(b, b + EMBED_BATCH);
    const vectors = await embedder.passages(batch.map((i) => chunks[i]!.text));
    batch.forEach((chunk, j) => embeddings.set(vectors.subarray(j * dims, (j + 1) * dims), chunk * dims));
    const done = Math.min(b + EMBED_BATCH, order.length);
    if ((b / EMBED_BATCH) % 50 === 0 || done === order.length) {
      const rate = done / ((performance.now() - embedStarted) / 1000);
      console.log(`  embedded ${done}/${order.length} (${rate.toFixed(0)}/s, ${elapsed()})`);
    }
  }

  // 3. Write atomically.
  await writeIndex(INDEX_PATH, {
    model: MODEL_ID,
    dims,
    documents,
    chunks,
    embeddings,
  });
  console.log(`index written: ${INDEX_PATH} — ${indexed.length} documents, ${chunks.length} passages, ${elapsed()}`);
}

await main();
