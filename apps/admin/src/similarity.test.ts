import { describe, expect, it } from 'vitest';
import type { OpenedCase } from './model';
import { makeCase, text } from './similarity.fixtures';
import { clusterCases, clusterReason, similarCases } from './similarity';

function chipote(code: string, day: string, story: string, captor: string): OpenedCase {
  return makeCase(code, 'detention', {
    'detention.D.1': text(story),
    'detention.D.2': { kind: 'date', exact: `2018-07-${day}` },
    'detention.D.3': { kind: 'choice', values: ['street'] },
    'detention.D.4': { kind: 'choice', values: ['national_police_uniformed', 'armed_civilians'] },
    'detention.E.lugares': {
      kind: 'table',
      rows: [{ place: 'El Chipote, Managua', dates: 'julio de 2018', authority: 'Dirección de Auxilio Judicial (DAJ)' }],
    },
    'detention.L.perpetradores': { kind: 'table', rows: [{ name: captor, institution: 'Policía Nacional, DAJ' }] },
  });
}

const A = chipote(
  'LP-AAAA-0001',
  '14',
  'Me detuvieron cerca de la universidad después de la marcha. Me llevaron encapuchado a El Chipote, donde me interrogaron y golpearon.',
  'Comisionado alias el Gato',
);
const B = chipote(
  'LP-AAAA-0002',
  '20',
  'Una patrulla y paramilitares me subieron a la camioneta tras la marcha. En El Chipote me interrogaron toda la noche y me golpearon.',
  'El Gato',
);
const C = chipote(
  'LP-AAAA-0003',
  '02',
  'Llegaron a mi casa sin orden judicial. Pasé semanas en El Chipote, en celdas de castigo; me golpearon durante los interrogatorios.',
  'alias Gato',
);
const CONFISCATION = makeCase('LP-CCCC-0001', 'confiscation', {
  'confiscation.C.1': { kind: 'choice', values: ['land'] },
  'confiscation.C.ubicacion': text('Masaya, Nindirí'),
  'confiscation.D.1': text(
    'La Procuraduría General de la República ocupó nuestra finca de café con una resolución que nunca nos notificaron.',
  ),
  'confiscation.D.2': { kind: 'choice', values: ['attorney_general_order'] },
  'confiscation.H.responsables': { kind: 'table', rows: [{ institution: 'Procuraduría General de la República' }] },
});
const CONFISCATION_2 = makeCase('LP-CCCC-0002', 'confiscation', {
  'confiscation.C.1': { kind: 'choice', values: ['business'] },
  'confiscation.C.ubicacion': text('Masaya, Masaya'),
  'confiscation.D.1': text('La Procuraduría tomó el local de mi negocio en 2023 y lo inscribió a nombre del Estado.'),
  'confiscation.D.2': { kind: 'choice', values: ['attorney_general_order'] },
  'confiscation.H.responsables': { kind: 'table', rows: [{ institution: 'Procuraduría General de la República (PGR)' }] },
});
const ALL = [CONFISCATION, A, B, C, CONFISCATION_2];

describe('similarCases', () => {
  it('ranks El Chipote detentions from the same month and unit above an unrelated confiscation', () => {
    for (const target of [A, B, C]) {
      const result = similarCases(target, ALL);
      const codes = result.map((r) => r.item.code);
      const siblings = [A, B, C].filter((c) => c !== target).map((c) => c.code);
      expect(codes.slice(0, 2).sort()).toEqual(siblings.sort());
      expect(codes).not.toContain(target.code);
      const confiscation = result.find((r) => r.item === CONFISCATION);
      for (const r of result.slice(0, 2)) expect(r.score).toBeGreaterThan(confiscation?.score ?? 0);
    }
  });

  it('explains the match with the shared place and period', () => {
    const [top] = similarCases(A, ALL);
    const labels = top!.reasons.map((r) => r.label.es);
    expect(labels.find((l) => l.startsWith('Mismo lugar:'))).toMatch(/^Mismo lugar: El Chipote\b/);
    expect(labels).toContain('Mismo período: julio de 2018');
    expect(labels).not.toContain('Mismo período: 2018');
    expect(top!.score).toBeGreaterThan(0);
    expect(top!.score).toBeLessThanOrEqual(1);
  });

  it('counts a staff group as a strong shared reason', () => {
    const x = makeCase('LP-GGGG-0001', 'general', { 'general.D.1': text('Hechos en León.') }, { groups: ['Caso colectivo, León'] });
    const y = makeCase('LP-GGGG-0002', 'gender', {}, { groups: ['caso colectivo,  león'] });
    const [match] = similarCases(x, [x, y, CONFISCATION]);
    expect(match?.item).toBe(y);
    expect(match?.reasons[0]).toEqual({ kind: 'group', label: { es: 'Mismo grupo: Caso colectivo, León', en: 'Same group: Caso colectivo, León' } });
  });

  it('handles empty and single-case lists', () => {
    expect(similarCases(A, [])).toEqual([]);
    expect(similarCases(A, [A])).toEqual([]);
  });

  it('respects the limit', () => {
    expect(similarCases(A, ALL, 1)).toHaveLength(1);
  });
});

describe('clusterCases', () => {
  it('groups the El Chipote detentions and the Procuraduría confiscations', () => {
    const clusters = clusterCases(ALL);
    expect(clusters.map((c) => c.map((i) => i.code))).toEqual([
      ['LP-AAAA-0001', 'LP-AAAA-0002', 'LP-AAAA-0003'],
      ['LP-CCCC-0001', 'LP-CCCC-0002'],
    ]);
    expect(clusterReason(ALL, clusters[0]!)?.kind).toMatch(/place|period|perpetrator/);
  });

  it('is deterministic regardless of input order', () => {
    const reversed = [...ALL].reverse();
    expect(clusterCases(reversed).map((c) => c.map((i) => i.code))).toEqual(clusterCases(ALL).map((c) => c.map((i) => i.code)));
  });

  it('returns no clusters for empty or single-case lists', () => {
    expect(clusterCases([])).toEqual([]);
    expect(clusterCases([A])).toEqual([]);
  });

  it('stays fast for 200 cases', () => {
    const many = Array.from({ length: 200 }, (_, i) => {
      const base = [A, B, C, CONFISCATION, CONFISCATION_2][i % 5]!;
      return { ...base, code: `LP-${String(i).padStart(4, '0')}-ZZZZ` };
    });
    const start = performance.now();
    clusterCases(many);
    expect(performance.now() - start).toBeLessThan(500);
  });
});
