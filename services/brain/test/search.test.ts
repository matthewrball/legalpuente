import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { ftsQuery, passageUrl, reciprocalRankFusion, search, type SearchRequest } from '../src/search';
import type { LoadedIndex } from '../src/store';
import { buildFixture, DOCUMENTS, fakeEmbed } from './fixture';

let index: LoadedIndex;
let cleanup: () => void;
beforeAll(async () => ({ index, cleanup } = await buildFixture()));
afterAll(() => cleanup());

const run = (query: string, extra: Partial<SearchRequest> = {}) => search(index, { query, k: 8, ...extra }, fakeEmbed);

describe('search', () => {
  test('finds lexical matches regardless of accents and case', async () => {
    const passages = await run('detencion arbitraria CHIPOTE');
    expect(passages[0]?.chunkId).toBe('mc-2018:1:0');
    expect(passages[0]).toMatchObject({ docId: 'mc-2018', page: 1, year: 2018, language: 'ES', sourceUrl: 'https://example.org/mc-2018' });
  });

  test('ranks a passage found by both signals above passages found by one', async () => {
    const passages = await run('tortura chipote');
    expect(passages[0]?.chunkId).toBe('ngo-2021:3:0');
    expect(passages.slice(1, 3).map((p) => p.chunkId).sort()).toEqual(['experts-2023:5:0', 'mc-2018:1:0']);
    expect(passages[0]).toMatchObject({ year: 2021, sourceUrl: 'https://example.org/ngo.pdf' });
  });

  test('filters exclude other languages, sections and years', async () => {
    const english = await run('periodistas medidas cautelares', { filters: { languages: ['EN'] } });
    expect(english.length).toBeGreaterThan(0);
    expect(new Set(english.map((p) => p.docId))).toEqual(new Set(['experts-2023']));

    const recent = await run('chipote', { filters: { yearFrom: 2021, yearTo: 2022 } });
    expect(recent.map((p) => p.docId)).not.toContain('mc-2018');
    expect(recent.map((p) => p.docId)).toContain('ngo-2021');

    const other = await run('periodistas', { filters: { sections: ['Other'], organizations: ['NGO'] } });
    expect(other.every((p) => p.section === 'Other')).toBe(true);
    expect(await run('periodistas', { filters: { sections: ['No such section'] } })).toEqual([]);
  });

  test('caps passages per document and drops repeated text', async () => {
    const passages = await run('periodistas medidas cautelares', { k: 20 });
    const perDoc = new Map<string, number>();
    for (const p of passages) perDoc.set(p.docId, (perDoc.get(p.docId) ?? 0) + 1);
    expect(perDoc.get('mc-2018')).toBe(3);
    expect(Math.max(...perDoc.values())).toBeLessThanOrEqual(3);
    expect(passages.filter((p) => p.text.startsWith('Texto repetido'))).toHaveLength(1);
  });

  test('respects k', async () => {
    expect(await run('periodistas', { k: 2 })).toHaveLength(2);
  });

  test('FTS syntax in the query never reaches MATCH', async () => {
    const hostile = ['"unterminated', 'a OR b NOT c AND', 'NEAR(chipote tortura, 2)', 'text:chipote', '*', '^chipote', '-(x) + {y}', '""', "l'été 'quoted'"];
    for (const query of hostile) await expect(run(query)).resolves.toBeInstanceOf(Array);
    expect(ftsQuery('"El Chipote" OR NOT (2018)*')).toBe('"chipote" OR "not" OR "2018"');
    expect(ftsQuery('" * ( ) -')).toBeNull();
  });
});

test('reciprocal rank fusion adds 1/(60 + rank) per list', () => {
  const fused = reciprocalRankFusion([
    [10, 20],
    [20, 30],
  ]);
  expect(fused.get(20)).toBeCloseTo(1 / 62 + 1 / 61);
  expect(fused.get(10)).toBeCloseTo(1 / 61);
  expect(fused.get(30)).toBeCloseTo(1 / 62);
});

describe('passageUrl', () => {
  const base = { ...DOCUMENTS[0]!, sourceUrl: 'https://example.org/record', downloadUrl: 'https://example.org/file.pdf' };
  test('a page of an original links to the file, so #page lands on it', () => {
    expect(passageUrl(base, 7)).toBe('https://example.org/file.pdf');
  });
  test('an extract links to its source page: its pages are not the full file’s pages', () => {
    expect(passageUrl({ ...base, fileKind: 'extracto' }, 7)).toBe('https://example.org/record');
  });
  test('a Word document without pages links to the source page', () => {
    expect(passageUrl(base, null)).toBe('https://example.org/record');
  });
});
