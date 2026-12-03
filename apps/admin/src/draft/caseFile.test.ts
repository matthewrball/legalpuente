import {
  IDENTITY_SHEET,
  INSTRUMENTS,
  VIOLATION_CATEGORIES,
  type Answer,
  type Answers,
  type InstrumentId,
  type Question,
  type SealedBox,
  type TestimonyPayload,
} from '@legalpuente/schema';
import { describe, expect, it, vi } from 'vitest';
import { EMPTY_WORK, type OpenedCase } from '../model';
import { buildCaseFile, caseFileToMarkdown, CONSENT_QUESTIONS, EVIDENCE_QUESTIONS, INVOLVED_CHOICE_QUESTIONS, MECHANISM_CONSENT } from './caseFile';
import { cleanModelText, generateDraft, localEndpoint, LocalModelError, streamDelta } from './localModel';

const BOX: SealedBox = {
  alg: 'ECDH-ES-P256+HKDF-SHA256+A256GCM',
  kid: 'test-testimony',
  epk: { kty: 'EC', crv: 'P-256', x: 'x', y: 'y' },
  iv: 'iv',
  ct: 'ct',
};

function openedCase(instrumentId: InstrumentId, patch: Partial<TestimonyPayload>): OpenedCase {
  const instrument = INSTRUMENTS[instrumentId];
  const category = VIOLATION_CATEGORIES.find((c) => c.instrument === instrumentId);
  const testimony: TestimonyPayload = {
    instrumentId,
    instrumentVersion: instrument.version,
    categoryId: category?.id ?? 'unsure',
    locale: 'es',
    startedAt: '2026-11-30T15:00:00.000Z',
    consent: {},
    answers: {},
    urgent: false,
    contactChannels: ['in_app'],
    evidence: [],
    ...patch,
  };
  return {
    code: 'LP-7K2M-Q9TR',
    record: {
      caseCode: 'LP-7K2M-Q9TR',
      receivedAt: '2026-12-01T10:00:00.000Z',
      status: 'in_review',
      statusUpdatedAt: '2026-12-01T10:00:00.000Z',
      testimony: BOX,
      work: null,
      workUpdatedAt: null,
      workUpdatedBy: null,
      hasIdentity: true,
      evidence: [],
      messages: [],
    },
    testimony,
    work: EMPTY_WORK,
    instrument,
    category,
  };
}

const respondentQuestions = (id: InstrumentId) =>
  INSTRUMENTS[id].sections
    .filter((s) => (s.audience ?? 'respondent') === 'respondent')
    .flatMap((s) => s.questions.filter((q) => (q.audience ?? 'respondent') === 'respondent'));

/** A plausible answer for any question, so tests can start from a complete testimony. */
function answerFor(q: Question): Answer {
  switch (q.input) {
    case 'shortText':
    case 'longText':
      return { kind: 'text', text: `Respuesta ${q.ref}` };
    case 'date':
      return { kind: 'date', exact: '2018-07-14' };
    case 'number':
      return { kind: 'number', value: 3 };
    case 'single':
    case 'multi':
      return { kind: 'choice', values: [q.choices[0]!.value] };
    case 'table':
      return { kind: 'table', rows: [Object.fromEntries(q.columns.map((c) => [c.id, `celda ${c.id}`]))] };
  }
}

describe('buildCaseFile', () => {
  it('orders the chronology: exact dates ascending first, then approximate ones in form order', () => {
    const file = buildCaseFile(
      openedCase('detention', {
        answers: {
          'detention.D.2': { kind: 'date', exact: '2018-07-14' },
          'detention.E.lugares': {
            kind: 'table',
            rows: [
              { place: 'El Chipote', dates: '2018-09-02' },
              { place: 'Estación de policía', dates: '2018-07-20' },
              { place: 'La Modelo', dates: 'agosto de 2018' },
            ],
          },
          'detention.H.episodios': { kind: 'table', rows: [{ when: 'el tercer día', place: 'celda de castigo' }] },
        },
      }),
      'es',
    );
    expect(file.chronology.map((e) => [e.ref, e.exact, e.when])).toEqual([
      ['D.2', '2018-07-14', '14 de julio de 2018'],
      ['E.lugares', '2018-07-20', '20 de julio de 2018'],
      ['E.lugares', '2018-09-02', '2 de septiembre de 2018'],
      ['E.lugares', null, 'agosto de 2018'],
      ['H.episodios', null, 'el tercer día'],
    ]);
    expect(file.chronology[1]!.detail).toBe('Estación de policía');
  });

  it('sorts date columns of a chronology table even when entered out of order', () => {
    const file = buildCaseFile(
      openedCase('persecution', {
        answers: {
          'persecution.D.cronologia': {
            kind: 'table',
            rows: [
              { date: '2021-05-10', type: 'Citación' },
              { date: '2019-02-01', type: 'Vigilancia' },
            ],
          },
        },
      }),
      'en',
    );
    expect(file.chronology.map((e) => e.exact)).toEqual(['2019-02-01', '2021-05-10']);
  });

  it('lists as gaps exactly the legal questions left unanswered or declined', () => {
    const answers: Answers = Object.fromEntries(respondentQuestions('detention').map((q) => [q.id, answerFor(q)]));
    delete answers['detention.D.6'];
    answers['detention.D.7'] = { kind: 'declined', reason: 'prefer_not' };
    answers['detention.F.1'] = { kind: 'declined', reason: 'dont_know' };
    answers['detention.C.1'] = { kind: 'text', text: '   ' };
    // Sensitive [S]: listed as a gap, but followed up in conversation rather than by message.
    delete answers['detention.G.10'];
    // Not legal-tagged: skipping it is not a gap.
    delete answers['detention.P.1'];

    const file = buildCaseFile(openedCase('detention', { answers }), 'es');

    expect(file.gaps.map((g) => [g.ref, g.status, g.reason, g.sensitive])).toEqual([
      ['C.1', 'missing', null, false],
      ['D.6', 'missing', null, false],
      ['D.7', 'declined', 'prefer_not', false],
      ['F.1', 'declined', 'dont_know', false],
      ['G.10', 'missing', null, true],
    ]);
    const prompt = (id: string) => respondentQuestions('detention').find((q) => q.id === id)!.prompt.es;
    expect(file.gapMessage).toContain(prompt('detention.D.6'));
    expect(file.gapMessage).toContain(prompt('detention.F.1'));
    // The person chose not to answer: the message does not ask again.
    expect(file.gapMessage).not.toContain(prompt('detention.D.7'));
    expect(file.gapMessage).not.toContain(prompt('detention.G.10'));
    expect(file.gapMessage).not.toMatch(/C\.1|D\.6|LP-/);

    const section = (id: string) => file.evidence.legal.find((s) => s.id === id)!;
    expect(section('D').missing).toEqual(['D.6']);
    expect(section('D').declined).toEqual(['D.7']);
    expect(section('D').answered).toContain('D.1');
  });

  it('keeps the gap message within what a status message can hold', () => {
    const file = buildCaseFile(openedCase('detention', {}), 'es');
    expect(file.gaps.length).toBeGreaterThan(40);
    expect(file.gapMessage.length).toBeLessThanOrEqual(2000);
    expect(file.gapMessage).toMatch(/…y \d+ preguntas más\.$/);
  });

  it('reports consent rows the person refused as not granted, and blocks the matching mechanisms', () => {
    const file = buildCaseFile(
      openedCase('detention', {
        consent: { internal_use: true, anonymous_public: true, iachr: false, un_sr_torture: true },
      }),
      'es',
    );
    const row = (id: string) => file.consent.rows.find((r) => r.id === id)!;
    expect(row('iachr').granted).toBe(false);
    expect(row('un_hrc_wgad').granted).toBe(false);
    expect(row('un_sr_torture').granted).toBe(true);

    const route = (name: string) => file.mechanisms.rows.find((m) => m.name === name)!.allowed;
    expect(route('Comisión Interamericana de Derechos Humanos')).toBe('not_allowed');
    expect(route('Grupo de Trabajo sobre la Detención Arbitraria (ONU)')).toBe('not_allowed');
    expect(route('Relator Especial sobre la tortura (ONU)')).toBe('allowed');
    expect(file.mechanisms.nameDisclosure).toBe(false);

    const markdown = caseFileToMarkdown(file, 'es');
    expect(markdown).toContain(`| ${row('iachr').label} | No autorizado |`);
    expect(markdown).toContain('cualquier envío debe ser anónimo');
  });

  it('marks mechanisms no consent row covers instead of guessing', () => {
    const file = buildCaseFile(openedCase('persecution', { consent: { iachr: true } }), 'es');
    const route = (name: string) => file.mechanisms.rows.find((m) => m.name === name)!.allowed;
    expect(route('Jurisdicción universal (Argentina)')).toBe('no_consent_row');
    expect(route('Comisión Interamericana de Derechos Humanos')).toBe('allowed');
  });

  it('writes markdown with the case code and nothing from the identity sheet', () => {
    const answers: Answers = Object.fromEntries(respondentQuestions('detention').map((q) => [q.id, answerFor(q)]));
    answers['identity.full_name'] = { kind: 'text', text: 'MARCA-NOMBRE-REAL' };
    const file = buildCaseFile(
      openedCase('detention', {
        answers,
        urgent: true,
        consent: { internal_use: true, reveal_name_confidentially: true },
        evidence: [
          {
            id: '6f1c2a40-3b7e-4c1a-9d2e-1f0a5b6c7d8e',
            uploadId: 'up-1',
            cipher: BOX,
            kind: 'image',
            mimeType: 'image/jpeg',
            size: 204_800,
            sha256: 'a'.repeat(64),
            originalSha256: 'b'.repeat(64),
            metadataStripped: true,
            description: 'Foto de la celda',
          },
        ],
      }),
      'es',
    );
    const markdown = caseFileToMarkdown(file, 'es');

    expect(markdown).toContain('# Borrador del expediente · LP-7K2M-Q9TR');
    expect(markdown).toContain('No es un documento final.');
    expect(markdown).toContain('> Respuesta D.1');
    expect(markdown).toContain('| Imagen (image/jpeg) | Foto de la celda | 200 KB | aaaaaaaaaaaa | eliminados |');
    expect(markdown).not.toContain('MARCA-NOMBRE-REAL');
    expect(markdown).not.toContain('identity.');
    for (const q of IDENTITY_SHEET) expect(markdown).not.toContain(q.prompt.es);
    expect(markdown).not.toContain('b'.repeat(12));
    expect(file.facts.find((f) => f.urgent)).toBeDefined();
  });

  it('only names questions and mechanisms that exist in the instruments', () => {
    const allQuestionIds = new Set(
      Object.values(INSTRUMENTS).flatMap((i) => i.sections.flatMap((s) => s.questions.map((q) => q.id))),
    );
    for (const id of [...EVIDENCE_QUESTIONS, ...INVOLVED_CHOICE_QUESTIONS, ...CONSENT_QUESTIONS]) {
      expect(allQuestionIds, id).toContain(id);
    }
    for (const [instrumentId, mapping] of Object.entries(MECHANISM_CONSENT)) {
      const instrument = INSTRUMENTS[instrumentId as InstrumentId];
      const names = instrument.mechanisms.map((m) => m.name.es);
      const consentIds = instrument.consent.map((c) => c.id);
      for (const [name, ids] of Object.entries(mapping)) {
        expect(names, `${instrumentId}: ${name}`).toContain(name);
        for (const id of ids) expect(consentIds, `${instrumentId}: ${id}`).toContain(id);
      }
    }
  });
});

describe('localModel', () => {
  it('accepts only servers on this computer', () => {
    expect(localEndpoint('http://127.0.0.1:8000/v1/')).toBe('http://127.0.0.1:8000/v1');
    expect(localEndpoint(' http://localhost:11434/v1 ')).toBe('http://localhost:11434/v1');
    expect(localEndpoint('http://[::1]:8000/v1')).toBe('http://[::1]:8000/v1');
    for (const url of [
      'https://api.openai.com/v1',
      'http://localhost.example.com/v1',
      'http://127.0.0.1.nip.io:8000/v1',
      'http://192.168.1.20:8000/v1',
      'http://user:secret@localhost:8000/v1',
    ]) {
      expect(() => localEndpoint(url), url).toThrow(expect.objectContaining({ code: 'not_local' }));
    }
    expect(() => localEndpoint('file:///etc/passwd')).toThrow(expect.objectContaining({ code: 'invalid_url' }));
    expect(() => localEndpoint('127.0.0.1:8000')).toThrow(LocalModelError);
  });

  it('never sends the case file to a remote endpoint', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    await expect(
      generateDraft({
        endpoint: 'https://api.openai.com/v1',
        model: 'gpt',
        apiKey: '',
        caseFileMarkdown: '# Borrador',
        code: 'LP-7K2M-Q9TR',
        locale: 'es',
        signal: new AbortController().signal,
        onText: () => {},
      }),
    ).rejects.toMatchObject({ code: 'not_local' });
    expect(fetchSpy).not.toHaveBeenCalled();
    fetchSpy.mockRestore();
  });

  it('reads streamed deltas and strips reasoning blocks', () => {
    expect(streamDelta('data: {"choices":[{"delta":{"content":"Hola"}}]}')).toBe('Hola');
    expect(streamDelta('data: [DONE]')).toBeNull();
    expect(streamDelta(': keep-alive')).toBeNull();
    expect(cleanModelText('<think>razonando</think>\n## 1. Resumen\n**Hechos** [D.1]')).toBe('1. Resumen\nHechos [D.1]');
    expect(cleanModelText('<think>todavía pensando')).toBe('');
  });
});
