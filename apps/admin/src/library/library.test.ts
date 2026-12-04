import type { BrainPassage } from '@legalpuente/schema';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { askMessages, retrievalQuery } from './ask';
import { brainEndpoint, brainHealth, brainSearch } from './brainClient';
import {
  citedParts,
  excerptWindow,
  formatCitation,
  highlightRanges,
  mergePassages,
  queryTerms,
  sourceHref,
  textParts,
} from './passages';

/** Synthetic passage; no real catalogue record. */
function passage(patch: Partial<BrainPassage> = {}): BrainPassage {
  return {
    chunkId: 'doc-1#p3-0',
    docId: 'doc-1',
    title: 'Informe de prueba sobre detenciones',
    organization: 'Organismo de Ejemplo',
    section: 'Sección de prueba',
    documentType: 'Informe',
    docSymbol: 'X/TEST/1',
    language: 'ES',
    year: 2023,
    publicationDate: '2023-03-01',
    page: 12,
    text: 'Texto del pasaje.',
    score: 0.5,
    sourceUrl: 'https://example.org/informe.pdf',
    ...patch,
  };
}

const highlighted = (text: string, query: string) =>
  textParts(text, highlightRanges(text, queryTerms(query)))
    .filter((p) => p.hit)
    .map((p) => p.text);

describe('citations', () => {
  it('formats organization, title, symbol, year, page and URL', () => {
    const p = passage();
    expect(formatCitation(p)).toBe(
      'Organismo de Ejemplo, Informe de prueba sobre detenciones (X/TEST/1), 2023, p. 12, https://example.org/informe.pdf',
    );
    expect(formatCitation(p, 'markdown')).toBe(
      'Organismo de Ejemplo, *Informe de prueba sobre detenciones* (X/TEST/1), 2023, p. 12, https://example.org/informe.pdf',
    );
  });

  it('leaves out what a document does not have and escapes HTML', () => {
    const p = passage({ docSymbol: '', year: null, publicationDate: 'marzo de 2019', page: null, title: 'A <b> & "c"' });
    expect(formatCitation(p)).toBe('Organismo de Ejemplo, A <b> & "c", 2019, https://example.org/informe.pdf');
    expect(formatCitation(p, 'html')).toBe(
      'Organismo de Ejemplo, <i>A &lt;b&gt; &amp; &quot;c&quot;</i>, 2019, https://example.org/informe.pdf',
    );
  });

  it('opens PDFs on the cited page and refuses non-web links', () => {
    expect(sourceHref(passage())).toBe('https://example.org/informe.pdf#page=12');
    expect(sourceHref(passage({ page: null }))).toBe('https://example.org/informe.pdf');
    expect(sourceHref(passage({ sourceUrl: 'https://example.org/a.pdf#page=3' }))).toBe('https://example.org/a.pdf#page=3');
    expect(sourceHref(passage({ sourceUrl: 'javascript:alert(1)' }))).toBeNull();
    expect(sourceHref(passage({ sourceUrl: 'informe.pdf' }))).toBeNull();
    expect(formatCitation(passage({ sourceUrl: 'javascript:alert(1)' }))).not.toContain('javascript');
  });
});

describe('highlighting', () => {
  it('matches whole words regardless of accents, case and plural', () => {
    const text = 'Las detenciones arbitrarias en Managua; la DETENCIÓN de opositores. Retención no cuenta.';
    expect(highlighted(text, 'detención arbitraria')).toEqual(['detenciones', 'arbitrarias', 'DETENCIÓN']);
  });

  it('ignores stopwords and very short words', () => {
    expect(queryTerms('¿Qué dijo la CIDH de los presos en 2019?')).toEqual(['preso', 'dijo', 'cidh', '2019']);
  });

  it('splits text into plain and marked runs that rebuild the original', () => {
    const text = 'Informe sobre tortura y tortura psicológica.';
    const parts = textParts(text, highlightRanges(text, queryTerms('tortura')));
    expect(parts.map((p) => p.text).join('')).toBe(text);
    expect(parts.filter((p) => p.hit)).toHaveLength(2);
  });

  it('keeps an excerpt around the first match, cut on word boundaries', () => {
    const text = `${'palabra '.repeat(200)}desnacionalización ${'otra '.repeat(200)}`;
    const ranges = highlightRanges(text, queryTerms('desnacionalización'));
    const { start, end } = excerptWindow(text, ranges, 300);
    expect(end - start).toBeLessThanOrEqual(300);
    expect(start).toBeLessThan(ranges[0]![0]);
    expect(end).toBeGreaterThan(ranges[0]![1]);
    expect(text[start - 1]).toBe(' ');
    expect(excerptWindow('corto', [], 300)).toEqual({ start: 0, end: 5 });
  });
});

describe('answer citations', () => {
  it('turns [n], [n, m] and [n-m] into references', () => {
    const refs = citedParts('Hubo detenciones [1]. Otros casos [2, 4] y [5-6]. Fecha [D.1].', '')
      .filter((p) => p.kind === 'ref')
      .map((p) => (p.kind === 'ref' ? p.n : 0));
    expect(refs).toEqual([1, 2, 4, 5, 6]);
  });

  it('reads [B#] sources apart from question references', () => {
    const parts = citedParts('Según el relato [D.1], podría constituir tortura [B2, B3].', 'B');
    expect(parts.filter((p) => p.kind === 'ref').map((p) => (p.kind === 'ref' ? p.label : ''))).toEqual(['B2', 'B3']);
    expect(parts.map((p) => (p.kind === 'text' ? p.text : `[${p.label}]`)).join('')).toBe(
      'Según el relato [D.1], podría constituir tortura [B2][B3].',
    );
  });
});

describe('merging case queries', () => {
  it('takes each query’s best passages in turn, without repeating a chunk, up to the cap', () => {
    const a = [passage({ chunkId: 'a1' }), passage({ chunkId: 'shared' }), passage({ chunkId: 'a3' })];
    const b = [passage({ chunkId: 'shared' }), passage({ chunkId: 'b2' })];
    expect(mergePassages([a, b], 10).map((p) => p.chunkId)).toEqual(['a1', 'shared', 'b2', 'a3']);
    expect(mergePassages([a, b], 3).map((p) => p.chunkId)).toEqual(['a1', 'shared', 'b2']);
  });

  it('numbers the passages it sends to the model', () => {
    const sources = [passage(), passage({ chunkId: 'x', text: 'Segundo.' })].map((p) => ({ kind: 'library' as const, passage: p }));
    const [system, user] = askMessages('¿Qué pasó?', sources, 'es');
    expect(system!.content).toContain('[1]');
    expect(user!.content).toContain('[1] Organismo de Ejemplo, Informe de prueba sobre detenciones (X/TEST/1), 2023, p. 12\nTexto del pasaje.');
    expect(user!.content).toContain('[2] ');
  });

  it('sends a follow-up with the last answers as context, without their old citation numbers', () => {
    const history = [
      { question: 'Primera', answer: 'Uno [1].' },
      { question: '¿Qué otorgó la CIDH?', answer: 'Medidas cautelares [2, 3] a 40 personas [5].' },
      { question: 'Tercera', answer: 'Tres [1-2].' },
    ];
    const messages = askMessages('¿Y en 2023?', [{ kind: 'library', passage: passage() }], 'es', { history });
    // System, the two latest exchanges, then the question with this turn's sources.
    expect(messages.map((m) => m.role)).toEqual(['system', 'user', 'assistant', 'user', 'assistant', 'user']);
    expect(messages[2]!.content).toBe('Medidas cautelares a 40 personas.');
    expect(messages[4]!.content).toBe('Tres.');
    expect(messages[5]!.content).toContain('Pregunta: ¿Y en 2023?');
    expect(messages[5]!.content).toContain('[1] Organismo de Ejemplo');
  });

  it('searches a short follow-up together with the question before it', () => {
    expect(retrievalQuery('¿y en 2023?', 'medidas cautelares de la CIDH')).toBe('medidas cautelares de la CIDH ¿y en 2023?');
    const full = '¿Qué dijo la ONU sobre la privación de la nacionalidad en 2023?';
    expect(retrievalQuery(full, 'medidas cautelares de la CIDH')).toBe(full);
    expect(retrievalQuery('  presos políticos ')).toBe('presos políticos');
  });
});

describe('brain client', () => {
  afterEach(() => vi.restoreAllMocks());

  it('accepts only a library on this computer', () => {
    expect(brainEndpoint('http://127.0.0.1:8100/')).toBe('http://127.0.0.1:8100');
    expect(brainEndpoint('http://localhost:8100')).toBe('http://localhost:8100');
    for (const url of ['https://brain.example.org', 'http://192.168.1.20:8100', 'http://127.0.0.1.nip.io:8100']) {
      expect(() => brainEndpoint(url), url).toThrow(expect.objectContaining({ code: 'not_local' }));
    }
    expect(() => brainEndpoint('127.0.0.1:8100')).toThrow(expect.objectContaining({ name: 'BrainError' }));
  });

  it('never sends a query off this computer', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    await expect(brainSearch('https://brain.example.org', { query: 'El Chipote 2018' })).rejects.toMatchObject({ code: 'not_local' });
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('tells a missing index, a wrong service and a dead port apart', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    fetchSpy.mockResolvedValueOnce(new Response('index missing', { status: 503 }));
    await expect(brainHealth('http://127.0.0.1:8100')).rejects.toMatchObject({ code: 'no_index', status: 503 });
    fetchSpy.mockResolvedValueOnce(Response.json({ data: [{ id: 'some-model' }] }));
    await expect(brainHealth('http://127.0.0.1:8100')).rejects.toMatchObject({ code: 'invalid_response' });
    fetchSpy.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    await expect(brainHealth('http://127.0.0.1:8100')).rejects.toMatchObject({ code: 'unreachable' });
    fetchSpy.mockResolvedValueOnce(new Response('bad request', { status: 400 }));
    await expect(brainSearch('http://127.0.0.1:8100', { query: 'tortura' })).rejects.toMatchObject({ code: 'http', status: 400 });
  });

  it('posts a valid request and returns parsed passages', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(Response.json({ passages: [passage()] }));
    const passages = await brainSearch('http://127.0.0.1:8100', { query: '  tortura  ', k: 6 });
    expect(passages).toEqual([passage()]);
    const [url, init] = fetchSpy.mock.calls[0]!;
    expect(url).toBe('http://127.0.0.1:8100/search');
    expect(JSON.parse(String(init?.body))).toEqual({ query: 'tortura', k: 6 });
    await expect(brainSearch('http://127.0.0.1:8100', { query: 'x' })).rejects.toMatchObject({ code: 'invalid_request' });
  });
});
