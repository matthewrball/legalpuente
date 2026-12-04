import { describe, expect, it } from 'vitest';
import { makeCase, text } from '../similarity.fixtures';
import { askMessages } from './ask';
import { caseOverview, casePassages, OVERVIEW_CASES, searchCases } from './caseSources';

const ARREST = makeCase(
  'LP-AAAA-0001',
  'detention',
  {
    'detention.D.1': text('Llegaron a mi casa sin orden judicial y me subieron a una camioneta Hilux blanca sin placas.'),
    'detention.D.8': text('Me tiraron al suelo y me pusieron las esposas muy apretadas.'),
    'detention.G.1': text('La celda era pequeña y dormíamos en el piso.'),
    'detention.H.1': text('Me interrogaron de noche sobre los tranques.'),
  },
  { urgent: true, groups: ['Detenciones 2018'] },
);
const CONFISCATION = makeCase('LP-CCCC-0001', 'confiscation', {
  'confiscation.D.1': text('La Procuraduría ocupó nuestra finca de café en 2023 con una resolución que nunca nos notificaron.'),
});
const ALL = [ARREST, CONFISCATION];

describe('open cases as Ask sources', () => {
  it('finds the answers that match the question, folding plurals and accents', () => {
    const found = searchCases(ALL, '¿Qué casos describen detenciones sin órdenes judiciales?', 'es');
    expect(found[0]).toMatchObject({ code: 'LP-AAAA-0001', ref: 'D.1' });
    expect(searchCases(ALL, 'fincas confiscadas por la procuraduria', 'es')[0]?.code).toBe('LP-CCCC-0001');
  });

  it('brings a case named by its code even when no word matches, at most three answers per case', () => {
    const found = searchCases(ALL, 'Resuma lp-aaaa-0001', 'es');
    expect(found.length).toBe(3);
    expect(found.every((p) => p.code === 'LP-AAAA-0001')).toBe(true);
  });

  it('leaves out declined answers and recordings nobody has transcribed yet', () => {
    const partial = makeCase('LP-BBBB-0001', 'detention', {
      'detention.D.1': { kind: 'text', text: '', dictated: true, transcriptPending: true },
      'detention.D.8': { kind: 'declined', reason: 'prefer_not' },
      'detention.G.1': text('Una celda sin luz.'),
    });
    expect(casePassages(partial, 'es').map((p) => p.ref)).toEqual(['G.1']);
  });

  it('lists every open case in the overview with its type, status, urgency and groups', () => {
    const overview = caseOverview(ALL, 'es');
    expect(overview).toContain('LP-AAAA-0001');
    expect(overview).toContain('urgente');
    expect(overview).toContain('grupos: Detenciones 2018');
    expect(overview.split('\n')).toHaveLength(2);
  });

  it('past its limit, lists urgent cases first, then the newest, and says how many it leaves out', () => {
    const day = (i: number) => `2026-0${1 + Math.floor(i / 28)}-${String(1 + (i % 28)).padStart(2, '0')}T10:00:00.000Z`;
    const many = Array.from({ length: OVERVIEW_CASES + 5 }, (_, i) =>
      // The two urgent cases are the oldest: a plain cut by date would drop them.
      makeCase(`LP-TEST-${String(i).padStart(4, '0')}`, 'detention', {}, { urgent: i < 2, receivedAt: day(i) }),
    );
    const lines = caseOverview(many, 'en').split('\n');
    expect(lines[0]).toContain('LP-TEST-0001');
    expect(lines[1]).toContain('LP-TEST-0000');
    expect(lines[2]).toContain(`LP-TEST-${String(OVERVIEW_CASES + 4).padStart(4, '0')}`);
    expect(lines.join('\n')).not.toContain('LP-TEST-0002');
    expect(lines.at(-1)).toBe(
      `INCOMPLETE LIST: ${OVERVIEW_CASES} of ${OVERVIEW_CASES + 5} open cases are listed (urgent first, then newest); 5 are not. Any answer about the whole list must say so.`,
    );
  });

  it('numbers case passages and library passages in one list for the model', () => {
    const [passage] = searchCases(ALL, 'camioneta Hilux', 'es');
    const library = {
      chunkId: 'x',
      docId: 'd',
      title: 'Informe de prueba',
      organization: 'CIDH',
      documentType: 'Informe',
      docSymbol: 'X/1',
      year: 2023,
      publicationDate: '',
      page: 4,
      language: 'ES' as const,
      section: 'Informes',
      sourceUrl: 'https://example.org/x.pdf',
      text: 'Pasaje público.',
      score: 1,
    };
    const messages = askMessages('¿Qué pasó?', [{ kind: 'case', passage: passage! }, { kind: 'library', passage: library }], 'es', {
      overview: caseOverview(ALL, 'es'),
    });
    const user = messages.at(-1)!.content;
    expect(user).toContain('Resumen de los casos abiertos:\n- LP-AAAA-0001');
    expect(user).toContain('[1] Caso LP-AAAA-0001 · ');
    expect(user).toContain('[2] CIDH, Informe de prueba (X/1), 2023, p. 4\nPasaje público.');
    expect(user).not.toContain('https://example.org');
  });
});
