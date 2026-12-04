/**
 * Hybrid retrieval over a loaded index: FTS5 BM25 and cosine similarity, fused with Reciprocal Rank Fusion, then
 * filtered, de-duplicated and capped per document so answers span sources. The query embedding is injected, so this
 * module runs without the model (tests use a deterministic fake).
 */
import type { BrainFilters, BrainHealth, BrainPassage } from '@legalpuente/schema';
import type { IndexDocument, LoadedIndex } from './store';

/** A validated BrainSearchRequest (defaults applied). */
export interface SearchRequest {
  query: string;
  k: number;
  filters?: BrainFilters;
}
/** Embeds the raw user query (the embedder adds any model-specific prefix); returns an L2-normalized vector. */
export type EmbedQuery = (query: string) => Promise<Float32Array>;

const CANDIDATES = 100;
const RRF_K = 60;
const MAX_PER_DOCUMENT = 3;
/** Cosine similarity above which two passages count as the same text (reprints, translations of tables…). */
const DUPLICATE_SIMILARITY = 0.97;
const MAX_QUERY_TERMS = 32;

const STOPWORDS = new Set(
  (
    'de la el los las del al en y o u a e que por para con sin se su sus un una unos unas es son lo le les como ' +
    'mas más pero sobre entre este esta estos estas ese esa the of and or to in on for with by an at from is are be as ' +
    'that this these those it its was were'
  ).split(' '),
);

/**
 * Builds a safe FTS5 MATCH expression from free text: words only (FTS syntax and punctuation dropped), stopwords
 * removed, each term quoted, terms OR-ed. Returns null when nothing searchable remains.
 */
export function ftsQuery(text: string): string | null {
  const terms = new Set<string>();
  for (const word of text.normalize('NFKC').toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []) {
    if ((word.length < 2 && !/\d/.test(word)) || STOPWORDS.has(word)) continue;
    terms.add(word);
    if (terms.size === MAX_QUERY_TERMS) break;
  }
  return terms.size ? [...terms].map((t) => `"${t}"`).join(' OR ') : null;
}

export function documentYear(doc: IndexDocument): number | null {
  if (doc.referenceYear !== null) return doc.referenceYear;
  const year = Number.parseInt(doc.publicationDate.slice(0, 4), 10);
  return Number.isFinite(year) ? year : null;
}

/** Documents allowed by the filters, or null when nothing is filtered. Empty lists do not filter. */
function allowedDocuments(index: LoadedIndex, filters: SearchRequest['filters']): Uint8Array | null {
  if (!filters) return null;
  const sections = filters.sections?.length ? new Set(filters.sections) : null;
  const organizations = filters.organizations?.length ? new Set(filters.organizations) : null;
  const languages = filters.languages?.length ? new Set<string>(filters.languages) : null;
  const { yearFrom, yearTo } = filters;
  if (!sections && !organizations && !languages && yearFrom === undefined && yearTo === undefined) return null;
  return Uint8Array.from(index.documents, (doc) => {
    const year = documentYear(doc);
    const ok =
      (!sections || sections.has(doc.section)) &&
      (!organizations || organizations.has(doc.organization)) &&
      (!languages || languages.has(doc.language)) &&
      (yearFrom === undefined || (year !== null && year >= yearFrom)) &&
      (yearTo === undefined || (year !== null && year <= yearTo));
    return ok ? 1 : 0;
  });
}

/** Chunk indexes of the BM25 top hits, best first. */
function lexicalRanking(index: LoadedIndex, match: string, allowed: Uint8Array | null): number[] {
  if (!allowed) {
    return index.db
      .query<{ n: number }, [string, number]>('SELECT rowid AS n FROM chunks_fts WHERE chunks_fts MATCH ? ORDER BY rank LIMIT ?')
      .all(match, CANDIDATES)
      .map((r) => r.n - 1);
  }
  const docIds = JSON.stringify(index.documents.filter((_, i) => allowed[i]).map((d) => d.id));
  return index.db
    .query<{ n: number }, [string, string, number]>(
      `SELECT rowid AS n FROM chunks_fts
       WHERE chunks_fts MATCH ? AND doc_id IN (SELECT value FROM json_each(?))
       ORDER BY rank LIMIT ?`,
    )
    .all(match, docIds, CANDIDATES)
    .map((r) => r.n - 1);
}

function dot(matrix: Float32Array, row: number, vector: Float32Array, dims: number): number {
  let sum = 0;
  const offset = row * dims;
  for (let d = 0; d < dims; d += 1) sum += matrix[offset + d]! * vector[d]!;
  return sum;
}

/** Chunk indexes of the cosine top hits, best first (vectors are normalized, so dot product = cosine). */
function vectorRanking(index: LoadedIndex, vector: Float32Array, allowed: Uint8Array | null): number[] {
  const { matrix, dims, chunkDoc } = index;
  if (vector.length !== dims) throw new Error(`query embedding has ${vector.length} dimensions, index has ${dims}`);
  // Sorted ascending by score; top[0] is the weakest kept candidate.
  const top: { chunk: number; score: number }[] = [];
  for (let chunk = 0; chunk < chunkDoc.length; chunk += 1) {
    if (allowed && !allowed[chunkDoc[chunk]!]) continue;
    const score = dot(matrix, chunk, vector, dims);
    if (top.length === CANDIDATES && score <= top[0]!.score) continue;
    let at = top.findIndex((t) => t.score > score);
    if (at === -1) at = top.length;
    top.splice(at, 0, { chunk, score });
    if (top.length > CANDIDATES) top.shift();
  }
  return top.reverse().map((t) => t.chunk);
}

/** Reciprocal Rank Fusion: each ranking adds 1 / (k + rank) for the chunks it contains (rank is 1-based). */
export function reciprocalRankFusion(rankings: number[][], k = RRF_K): Map<number, number> {
  const fused = new Map<number, number>();
  for (const ranking of rankings) {
    ranking.forEach((chunk, i) => fused.set(chunk, (fused.get(chunk) ?? 0) + 1 / (k + i + 1)));
  }
  return fused;
}

const textKey = (text: string) => text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

export async function search(index: LoadedIndex, request: SearchRequest, embed: EmbedQuery): Promise<BrainPassage[]> {
  const allowed = allowedDocuments(index, request.filters);
  if (allowed && !allowed.includes(1)) return [];
  const match = ftsQuery(request.query);
  const [lexical, vector] = await Promise.all([
    match ? lexicalRanking(index, match, allowed) : [],
    embed(request.query).then((v) => vectorRanking(index, v, allowed)),
  ]);
  const fused = [...reciprocalRankFusion([lexical, vector])].sort((a, b) => b[1] - a[1] || a[0] - b[0]);

  const picked: { chunk: number; score: number }[] = [];
  const perDocument = new Map<number, number>();
  const seenText = new Set<string>();
  for (const [chunk, score] of fused) {
    if (picked.length === request.k) break;
    const doc = index.chunkDoc[chunk]!;
    if ((perDocument.get(doc) ?? 0) >= MAX_PER_DOCUMENT) continue;
    const key = textKey(index.chunkText[chunk]!);
    if (seenText.has(key)) continue;
    const vector = index.matrix.subarray(chunk * index.dims, (chunk + 1) * index.dims);
    if (picked.some((p) => dot(index.matrix, p.chunk, vector, index.dims) >= DUPLICATE_SIMILARITY)) continue;
    seenText.add(key);
    perDocument.set(doc, (perDocument.get(doc) ?? 0) + 1);
    picked.push({ chunk, score });
  }

  return picked.map(({ chunk, score }) => {
    const doc = index.documents[index.chunkDoc[chunk]!]!;
    const page = index.chunkPage[chunk]!;
    return {
      chunkId: index.chunkId[chunk]!,
      docId: doc.id,
      title: doc.title,
      organization: doc.organization,
      section: doc.section,
      documentType: doc.documentType,
      docSymbol: doc.docSymbol,
      language: doc.language,
      year: documentYear(doc),
      publicationDate: doc.publicationDate,
      page,
      text: index.chunkText[chunk]!,
      score,
      sourceUrl: passageUrl(doc, page),
    };
  });
}

/**
 * Where "open source" goes. A passage with a page links to the original file so the portal's `#page=N` lands on
 * it; extracts are excerpts of a larger file whose page numbers differ, so they link to their source page.
 */
export function passageUrl(doc: IndexDocument, page: number | null): string {
  if (page !== null && doc.downloadUrl && doc.fileKind === 'original') return doc.downloadUrl;
  return doc.sourceUrl || doc.downloadUrl;
}

export function indexHealth(index: LoadedIndex): BrainHealth {
  const sorted = (values: Iterable<string>) => [...new Set(values)].sort((a, b) => a.localeCompare(b, 'es'));
  const years = new Set<number>();
  for (const doc of index.documents) {
    const year = documentYear(doc);
    if (year !== null) years.add(year);
  }
  return {
    documents: index.documents.length,
    chunks: index.chunkDoc.length,
    model: index.model,
    builtAt: index.builtAt,
    sections: sorted(index.documents.map((d) => d.section)),
    organizations: sorted(index.documents.map((d) => d.organization)),
    years: [...years].sort((a, b) => b - a),
  };
}
