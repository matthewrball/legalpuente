/** A tiny synthetic index: four fake documents with hand-placed embeddings, so tests control both signals. */
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { type IndexChunk, type IndexDocument, type LoadedIndex, loadIndex, writeIndex } from '../src/store';

export const DIMS = 9;

/** Unit vector with weight on the given axes. */
export function vec(...axes: number[]): Float32Array {
  const v = new Float32Array(DIMS);
  for (const axis of axes) v[axis] = 1;
  const norm = Math.hypot(...v);
  return v.map((x) => x / norm);
}

const doc = (id: string, over: Partial<IndexDocument>): IndexDocument => ({
  id,
  title: `Synthetic report ${id}`,
  organization: 'Org A',
  section: 'Section A',
  documentType: 'Informe',
  docSymbol: '',
  language: 'ES',
  referenceYear: 2020,
  publicationDate: '2020-01-01',
  sourceUrl: `https://example.org/${id}`,
  downloadUrl: '',
  format: 'PDF',
  fileKind: 'original',
  relativeFile: `${id}.pdf`,
  pages: 10,
  topics: '',
  ...over,
});

export const DOCUMENTS: IndexDocument[] = [
  doc('mc-2018', { organization: 'Commission', section: 'Precautionary measures', referenceYear: 2018 }),
  doc('experts-2023', { organization: 'Experts', section: 'Expert group', language: 'EN', referenceYear: 2023 }),
  doc('ngo-2021', { organization: 'NGO', section: 'Other', referenceYear: null, publicationDate: '2021-06-30', sourceUrl: '', downloadUrl: 'https://example.org/ngo.pdf' }),
  doc('press-2022', { organization: 'NGO', section: 'Other', referenceYear: 2022 }),
];

const chunk = (docId: string, page: number, n: number, text: string, embedding: Float32Array) => ({
  chunk: { id: `${docId}:${page}:${n}`, docId, page, text } satisfies IndexChunk,
  embedding,
});

export const CHUNKS = [
  // Lexical match for "chipote", embedding far from every query vector.
  chunk('mc-2018', 1, 0, 'Detención arbitraria en El Chipote de estudiantes durante las protestas de 2018.', vec(0)),
  // Lexical match for "chipote" and close to the "torture" query vector: both signals.
  chunk('ngo-2021', 3, 0, 'Testimonios de tortura en la cárcel El Chipote, celdas de castigo, chipote.', vec(1, 2)),
  // Semantic only: no shared words, embedding equal to the "torture" query vector.
  chunk('experts-2023', 5, 0, 'Detainees described ill-treatment and beatings in custody.', vec(1)),
  chunk('experts-2023', 6, 0, 'Arbitrary detention of journalists was documented by the group.', vec(3)),
  // Five passages about journalists in one document, to exercise the per-document cap.
  ...[0, 1, 2, 3, 4].map((n) => chunk('mc-2018', 2 + n, 0, `Periodistas hostigados, caso número ${n}, medidas cautelares otorgadas.`, vec(4, n === 0 ? 5 : 6))),
  chunk('press-2022', 1, 0, 'Periodistas en el exilio tras el cierre de medios independientes.', vec(4, 7)),
  // Same text in two documents: only one may be returned.
  chunk('ngo-2021', 4, 0, 'Texto repetido sobre periodistas encarcelados.', vec(5, 6)),
  chunk('press-2022', 2, 0, 'Texto repetido sobre periodistas encarcelados.', vec(5, 7)),
];

export const QUERY_VECTORS: Record<string, Float32Array> = {
  'tortura chipote': vec(1),
  'periodistas medidas cautelares': vec(4),
};

/** Deterministic stand-in for the model: known queries map to fixed vectors, others to a direction no passage uses. */
export const fakeEmbed = async (query: string) => QUERY_VECTORS[query] ?? vec(8);

export async function buildFixture(): Promise<{ index: LoadedIndex; cleanup: () => void }> {
  const dir = mkdtempSync(join(tmpdir(), 'brain-test-'));
  const path = join(dir, 'brain.sqlite');
  const embeddings = new Float32Array(CHUNKS.length * DIMS);
  CHUNKS.forEach((c, i) => embeddings.set(c.embedding, i * DIMS));
  await writeIndex(path, { model: 'fake-model', dims: DIMS, documents: DOCUMENTS, chunks: CHUNKS.map((c) => c.chunk), embeddings });
  const index = loadIndex(path);
  return {
    index,
    cleanup: () => {
      index.db.close();
      rmSync(dir, { recursive: true, force: true });
    },
  };
}
