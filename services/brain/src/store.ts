/**
 * The index file (`.data/brain.sqlite`): document metadata, passages with their embeddings, an FTS5 table over the
 * passage text and build metadata. Written to a temp file and renamed into place, so a running server never sees a
 * half-built index.
 */
import { Database } from 'bun:sqlite';
import { existsSync, rmSync } from 'node:fs';
import { rename } from 'node:fs/promises';

export interface IndexDocument {
  id: string;
  title: string;
  organization: string;
  section: string;
  documentType: string;
  docSymbol: string;
  language: 'ES' | 'EN';
  referenceYear: number | null;
  publicationDate: string;
  sourceUrl: string;
  downloadUrl: string;
  format: string;
  fileKind: string;
  relativeFile: string;
  pages: number | null;
  topics: string;
}

export interface IndexChunk {
  id: string;
  docId: string;
  /** 1-based PDF page, null for Word documents. */
  page: number | null;
  text: string;
}

export interface IndexContent {
  model: string;
  dims: number;
  documents: IndexDocument[];
  chunks: IndexChunk[];
  /** Row-major `chunks.length × dims`, L2-normalized, in chunk order. */
  embeddings: Float32Array;
}

/** An index loaded for querying: metadata and the embedding matrix in memory, the database kept open for FTS. */
export interface LoadedIndex {
  db: Database;
  model: string;
  builtAt: string;
  dims: number;
  documents: IndexDocument[];
  /** Per chunk (chunk index = FTS rowid − 1): document index, id, page, text. */
  chunkDoc: Int32Array;
  chunkId: string[];
  chunkPage: (number | null)[];
  chunkText: string[];
  matrix: Float32Array;
}

const SCHEMA = `
CREATE TABLE meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE documents (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  organization TEXT NOT NULL,
  section TEXT NOT NULL,
  document_type TEXT NOT NULL,
  doc_symbol TEXT NOT NULL,
  language TEXT NOT NULL,
  reference_year INTEGER,
  publication_date TEXT NOT NULL,
  source_url TEXT NOT NULL,
  download_url TEXT NOT NULL,
  format TEXT NOT NULL,
  file_kind TEXT NOT NULL,
  relative_file TEXT NOT NULL,
  pages INTEGER,
  topics TEXT NOT NULL
);
CREATE TABLE chunks (
  n INTEGER PRIMARY KEY,
  id TEXT NOT NULL UNIQUE,
  doc_id TEXT NOT NULL REFERENCES documents(id),
  page INTEGER,
  text TEXT NOT NULL,
  embedding BLOB NOT NULL
);
CREATE VIRTUAL TABLE chunks_fts USING fts5(
  text, doc_id UNINDEXED,
  content='chunks', content_rowid='n',
  tokenize='unicode61 remove_diacritics 2'
);
`;

export async function writeIndex(path: string, content: IndexContent): Promise<void> {
  const { model, dims, documents, chunks, embeddings } = content;
  if (embeddings.length !== chunks.length * dims) throw new Error('embeddings do not match chunks × dims');
  const temp = `${path}.tmp-${process.pid}`;
  rmSync(temp, { force: true });
  const db = new Database(temp, { create: true, strict: true });
  try {
    db.run('PRAGMA journal_mode = OFF');
    db.run('PRAGMA synchronous = OFF');
    db.run(SCHEMA);
    db.transaction(() => {
      const insertDoc = db.prepare(
        `INSERT INTO documents VALUES ($id, $title, $organization, $section, $documentType, $docSymbol, $language,
          $referenceYear, $publicationDate, $sourceUrl, $downloadUrl, $format, $fileKind, $relativeFile, $pages, $topics)`,
      );
      for (const doc of documents) insertDoc.run({ ...doc });
      const insertChunk = db.prepare('INSERT INTO chunks VALUES ($n, $id, $docId, $page, $text, $embedding)');
      const bytes = new Uint8Array(embeddings.buffer, embeddings.byteOffset, embeddings.byteLength);
      chunks.forEach((chunk, i) => {
        insertChunk.run({ n: i + 1, ...chunk, embedding: bytes.subarray(i * dims * 4, (i + 1) * dims * 4) });
      });
      db.run("INSERT INTO chunks_fts(chunks_fts) VALUES ('rebuild')");
      const insertMeta = db.prepare('INSERT INTO meta VALUES ($key, $value)');
      const meta = {
        model,
        dims: String(dims),
        builtAt: new Date().toISOString(),
        documents: String(documents.length),
        chunks: String(chunks.length),
      };
      for (const [key, value] of Object.entries(meta)) insertMeta.run({ key, value });
    })();
    db.run("INSERT INTO chunks_fts(chunks_fts) VALUES ('optimize')");
  } catch (error) {
    db.close();
    rmSync(temp, { force: true });
    throw error;
  }
  db.close();
  await rename(temp, path);
}

/**
 * Embeddings of an existing index keyed by passage text, so a rebuild only embeds passages that changed.
 * Null when there is no index or it was built with another model.
 */
export function readEmbeddingCache(path: string, model: string, dims: number): Map<string, Uint8Array> | null {
  if (!existsSync(path)) return null;
  const db = new Database(path, { readonly: true, strict: true });
  try {
    const meta = Object.fromEntries(
      db.query<{ key: string; value: string }, []>('SELECT key, value FROM meta').all().map((r) => [r.key, r.value]),
    );
    if (meta.model !== model || Number(meta.dims) !== dims) return null;
    const cache = new Map<string, Uint8Array>();
    for (const row of db.query<{ text: string; embedding: Uint8Array }, []>('SELECT text, embedding FROM chunks').iterate()) {
      cache.set(row.text, row.embedding);
    }
    return cache;
  } finally {
    db.close();
  }
}

interface DocumentRow {
  id: string;
  title: string;
  organization: string;
  section: string;
  document_type: string;
  doc_symbol: string;
  language: 'ES' | 'EN';
  reference_year: number | null;
  publication_date: string;
  source_url: string;
  download_url: string;
  format: string;
  file_kind: string;
  relative_file: string;
  pages: number | null;
  topics: string;
}

export function loadIndex(path: string): LoadedIndex {
  const db = new Database(path, { readonly: true, strict: true });
  const meta = Object.fromEntries(
    db.query<{ key: string; value: string }, []>('SELECT key, value FROM meta').all().map((r) => [r.key, r.value]),
  );
  const dims = Number(meta.dims);
  const documents = db
    .query<DocumentRow, []>('SELECT * FROM documents ORDER BY id')
    .all()
    .map(
      (r): IndexDocument => ({
        id: r.id,
        title: r.title,
        organization: r.organization,
        section: r.section,
        documentType: r.document_type,
        docSymbol: r.doc_symbol,
        language: r.language,
        referenceYear: r.reference_year,
        publicationDate: r.publication_date,
        sourceUrl: r.source_url,
        downloadUrl: r.download_url,
        format: r.format,
        fileKind: r.file_kind,
        relativeFile: r.relative_file,
        pages: r.pages,
        topics: r.topics,
      }),
    );
  const docIndex = new Map(documents.map((d, i) => [d.id, i]));

  const total = db.query<{ count: number }, []>('SELECT count(*) AS count FROM chunks').get()!.count;
  const chunkDoc = new Int32Array(total);
  const chunkId: string[] = new Array(total);
  const chunkPage: (number | null)[] = new Array(total);
  const chunkText: string[] = new Array(total);
  const matrix = new Float32Array(total * dims);
  const matrixBytes = new Uint8Array(matrix.buffer);
  const rows = db.query<{ n: number; id: string; doc_id: string; page: number | null; text: string; embedding: Uint8Array }, []>(
    'SELECT n, id, doc_id, page, text, embedding FROM chunks ORDER BY n',
  );
  let i = 0;
  for (const row of rows.iterate()) {
    if (row.n !== i + 1) throw new Error(`index ${path} has non-contiguous chunk numbers`);
    chunkDoc[i] = docIndex.get(row.doc_id)!;
    chunkId[i] = row.id;
    chunkPage[i] = row.page;
    chunkText[i] = row.text;
    matrixBytes.set(row.embedding, i * dims * 4);
    i += 1;
  }
  return { db, model: meta.model ?? '', builtAt: meta.builtAt ?? '', dims, documents, chunkDoc, chunkId, chunkPage, chunkText, matrix };
}
