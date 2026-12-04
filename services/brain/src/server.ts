/**
 * Local brain server: `bun src/server.ts` (port `BRAIN_PORT`, default 8100). Binds 127.0.0.1 only.
 * Reloads the index when `index` rebuilds it, without a restart.
 */
import { statSync } from 'node:fs';
import { INDEX_PATH } from './catalog';
import { loadEmbedder } from './embed';
import { allowedOrigins, createHandler } from './http';
import { type LoadedIndex, loadIndex } from './store';

const port = Number(process.env.BRAIN_PORT ?? 8100);

let current: { index: LoadedIndex; mtimeMs: number } | null = null;
function getIndex(): LoadedIndex | null {
  const mtimeMs = statSync(INDEX_PATH, { throwIfNoEntry: false })?.mtimeMs;
  if (mtimeMs === undefined) return null;
  if (current?.mtimeMs !== mtimeMs) {
    const started = performance.now();
    const index = loadIndex(INDEX_PATH);
    current?.index.db.close();
    current = { index, mtimeMs };
    console.log(
      `index loaded: ${index.documents.length} documents, ${index.chunkDoc.length} passages (${Math.round(performance.now() - started)} ms)`,
    );
  }
  return current.index;
}

if (!getIndex()) console.warn(`no index at ${INDEX_PATH}; run \`pnpm --filter @legalpuente/brain run index\` (answering 503 until then)`);
const embedder = await loadEmbedder();
const origins = allowedOrigins();
const server = Bun.serve({
  hostname: '127.0.0.1',
  port,
  // An /embed batch: up to 64 texts of 2,000 characters.
  maxRequestBodySize: 256 * 1024,
  fetch: createHandler({ getIndex, embed: embedder.query, embedPassages: embedder.passages, origins }),
});
console.log(`brain listening on http://127.0.0.1:${server.port} (origins: ${[...origins].join(', ')})`);
