import {
  IDENTITY_SHEET,
  INSTRUMENTS,
  VIOLATION_CATEGORIES,
  type Answer,
  type Answers,
  type CaseWorkPayload,
  type EvidenceItem,
  type InstrumentId,
  type Question,
  type SealedBox,
  type TestimonyPayload,
} from '@legalpuente/schema';
import { describe, expect, it, vi } from 'vitest';
import { EMPTY_WORK, type OpenedCase } from '../model';
import {
  buildCaseFile,
  caseFileToMarkdown,
  CONSENT_QUESTIONS,
  EVIDENCE_QUESTIONS,
  INVOLVED_CHOICE_QUESTIONS,
  LIBRARY_ACTOR_QUESTIONS,
  LIBRARY_PLACE_QUESTIONS,
  LIBRARY_TERM_QUESTIONS,
  libraryQueries,
  MECHANISM_CONSENT,
} from './caseFile';
import { cleanModelText, draftingMessages, generateDraft, localEndpoint, LocalModelError, streamChat, streamDelta } from './localModel';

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
      appendsTo: null,
      additions: [],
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

  it('keeps an answer whose voice recording awaits transcription, marked pending instead of missing', () => {
    const file = buildCaseFile(
      openedCase('detention', { answers: { 'detention.D.1': { kind: 'text', text: '', transcriptPending: true } } }),
      'es',
    );
    const entry = file.account.flatMap((s) => s.entries).find((e) => e.ref === 'D.1');
    expect(entry).toMatchObject({ kind: 'narrative', text: '', pending: true });
    expect(file.gaps.map((g) => g.ref)).not.toContain('D.1');
    expect(caseFileToMarkdown(file, 'es')).toContain('_(transcripción pendiente)_');
  });

  const recording = (uploadId: string, questionId: string, field?: string): EvidenceItem => ({
    id: crypto.randomUUID(),
    uploadId,
    cipher: BOX,
    kind: 'audio',
    mimeType: 'audio/webm',
    size: 250_000,
    sha256: 'c'.repeat(64),
    originalSha256: 'c'.repeat(64),
    metadataStripped: true,
    recording: { questionId, ...(field ? { field } : {}), durationMs: 64_000, transcription: 'pending' },
  });
  const transcript = (text: string): NonNullable<CaseWorkPayload['transcripts']>[string] => ({
    text,
    by: 'staff@example.org',
    at: '2026-12-03T18:00:00.000Z',
    engine: 'whisper_local',
  });
  const withWork = (item: OpenedCase, transcripts: CaseWorkPayload['transcripts']): OpenedCase => ({ ...item, work: { ...EMPTY_WORK, transcripts } });

  it('uses the team’s reviewed transcript for an answer whose recording awaited transcription, labelled as such', () => {
    const item = withWork(
      openedCase('detention', {
        answers: { 'detention.D.1': { kind: 'text', text: '', dictated: true, transcriptPending: true } },
        evidence: [recording('rec-1', 'detention.D.1'), recording('rec-2', 'detention.D.1')],
      }),
      { 'rec-1': transcript('Me sacaron de la universidad.'), 'rec-2': transcript('Me llevaron a El Chipote.') },
    );
    const file = buildCaseFile(item, 'es');
    const entry = file.account.flatMap((s) => s.entries).find((e) => e.ref === 'D.1');
    expect(entry).toMatchObject({
      kind: 'narrative',
      text: 'Me sacaron de la universidad.\n\nMe llevaron a El Chipote.',
      pending: false,
      teamTranscript: true,
    });
    expect(file.evidence.files.map((f) => [f.pendingTranscript, f.teamTranscript])).toEqual([
      [false, true],
      [false, true],
    ]);

    const markdown = caseFileToMarkdown(file, 'es');
    expect(markdown).toContain('_(transcrito por el equipo a partir de la grabación de voz)_');
    expect(markdown).toContain('> Me sacaron de la universidad.\n>\n> Me llevaron a El Chipote.');
    expect(markdown).not.toContain('transcripción pendiente');
    // The local model drafts from this markdown, so the transcript reaches it with its label.
    expect(draftingMessages(markdown, item.code, 'es')[1]!.content).toContain('Me llevaron a El Chipote.');
    expect(caseFileToMarkdown(buildCaseFile(item, 'en'), 'en')).toContain('_(transcribed by the team from the voice recording)_');
  });

  it('fills an empty answer that has a recording, keeps typed text, and leaves the rest as the person wrote it', () => {
    const answers: Answers = {
      'detention.D.2': { kind: 'date', exact: '2018-07-14' },
      'detention.B.4': { kind: 'text', text: 'Lo escribí yo.', transcriptPending: true },
      'detention.B.7': { kind: 'text', text: 'Transcrito en el teléfono.', dictated: true },
    };
    const evidence = [
      recording('rec-d1', 'detention.D.1'),
      recording('rec-b4', 'detention.B.4'),
      recording('rec-b7', 'detention.B.7'),
      recording('rec-cell', 'detention.E.lugares', 'row1.place'),
    ];
    const without = buildCaseFile(openedCase('detention', { answers, evidence }), 'es');
    expect(without.gaps.map((g) => g.ref)).toContain('D.1');

    const file = buildCaseFile(
      withWork(openedCase('detention', { answers, evidence }), {
        'rec-d1': transcript('Pasó de noche.'),
        'rec-b4': transcript('Y lo dije también.'),
        'rec-b7': transcript('Otra versión.'),
        'rec-cell': transcript('El Chipote'),
      }),
      'es',
    );
    const entry = (ref: string) => file.account.flatMap((s) => s.entries).find((e) => e.ref === ref);
    expect(entry('D.1')).toMatchObject({ text: 'Pasó de noche.', teamTranscript: true });
    expect(file.gaps.map((g) => g.ref)).not.toContain('D.1');
    expect(entry('B.4')).toMatchObject({ kind: 'fact', text: 'Lo escribí yo.\n\nY lo dije también.', teamTranscript: true, pending: false });
    expect(entry('B.7')).toMatchObject({ text: 'Transcrito en el teléfono.', teamTranscript: false });
    // A table cell's recording does not answer the question's main text.
    expect(JSON.stringify(file.account)).not.toContain('El Chipote');
    expect(file.evidence.files.at(-1)).toMatchObject({ pendingTranscript: false, teamTranscript: true });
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

const allQuestions = () => Object.values(INSTRUMENTS).flatMap((i) => i.sections.flatMap((s) => s.questions));
const choiceLabel = (id: string, value: string) => {
  const q = allQuestions().find((x) => x.id === id)!;
  return ('choices' in q ? q.choices : undefined)!.find((c) => c.value === value)!.label.es;
};

describe('libraryQueries', () => {
  const detention = () =>
    openedCase('detention', {
      answers: {
        'detention.D.2': { kind: 'date', exact: '2018-07-14' },
        'detention.E.lugares': {
          kind: 'table',
          rows: [
            { place: 'El Chipote', dates: 'agosto de 2018', authority: 'Dirección de Auxilio Judicial', identified_by: 'MARCA-TESTIGO' },
            { place: 'La Modelo', dates: '2019-03-01' },
          ],
        },
        'detention.D.4': { kind: 'choice', values: ['national_police_uniformed', 'unidentified'] },
        'detention.F.6': { kind: 'choice', values: ['national_integrity_treason'] },
        'detention.H.3.asfixia': { kind: 'choice', values: ['bag_over_head'] },
        'detention.H.3.violencia_sexual': { kind: 'choice', values: ['rape'] },
        'detention.H.episodios': { kind: 'table', rows: [{ when: 'el tercer día', place: 'MARCA-CELDA', people_roles: 'MARCA-CARCELERO' }] },
        'detention.L.perpetradores': {
          kind: 'table',
          rows: [{ name: 'MARCA-PERPETRADOR', institution: 'Policía Nacional', features: 'MARCA-RASGOS' }],
        },
        'detention.B.1': { kind: 'text', text: 'MARCA-EDAD' },
        'detention.B.4': { kind: 'text', text: 'MARCA-OCUPACION' },
        'detention.B.9': { kind: 'text', text: 'MARCA-PAIS' },
        'detention.D.1': { kind: 'text', text: 'MARCA-RELATO' },
        'identity.full_name': { kind: 'text', text: 'MARCA-NOMBRE' },
      },
    });

  it('builds queries from the places, period, institutions and violation terms of the case', () => {
    const queries = libraryQueries(detention(), 'es');
    expect(queries.length).toBeGreaterThanOrEqual(2);
    expect(queries.length).toBeLessThanOrEqual(4);
    const all = queries.join('\n');
    for (const expected of [
      'El Chipote',
      'La Modelo',
      '2018–2019',
      'Nicaragua',
      'Policía Nacional',
      'Dirección de Auxilio Judicial',
      choiceLabel('detention.D.4', 'national_police_uniformed'),
      choiceLabel('detention.F.6', 'national_integrity_treason'),
      choiceLabel('detention.H.3.asfixia', 'bag_over_head'),
    ]) {
      expect(all).toContain(expected);
    }
    for (const q of queries) {
      expect(q.trim().length).toBeGreaterThanOrEqual(2);
      expect(q.length).toBeLessThanOrEqual(400);
      expect(q).not.toContain('\n');
    }
  });

  it('leaves out names, profile answers, narratives, typed text in sensitive sections and [S] questions', () => {
    const all = libraryQueries(detention(), 'es').join('\n');
    expect(all).not.toMatch(/MARCA-/);
    expect(all).not.toContain(choiceLabel('detention.H.3.violencia_sexual', 'rape'));
    expect(all).not.toContain(choiceLabel('detention.D.4', 'unidentified'));
  });

  it('still gives two queries for a nearly empty case, in the reviewer’s language', () => {
    const queries = libraryQueries(openedCase('persecution', {}), 'en');
    expect(queries).toHaveLength(2);
    expect(queries[0]).toBe(`${INSTRUMENTS.persecution.title.en} Nicaragua`);
  });

  it('only names questions and columns that exist in the instruments', () => {
    const byId = new Map(allQuestions().map((q) => [q.id, q]));
    for (const id of [...LIBRARY_TERM_QUESTIONS, ...LIBRARY_ACTOR_QUESTIONS]) {
      expect(byId.get(id)?.input, id).toMatch(/^(single|multi)$/);
    }
    for (const ref of LIBRARY_PLACE_QUESTIONS) {
      const [id, column] = ref.split('/');
      const q = byId.get(id!);
      expect(q, ref).toBeDefined();
      if (column) expect(q?.input === 'table' && q.columns.some((c) => c.id === column), ref).toBe(true);
    }
  });

  it('adds the library part to the markdown only when sources are loaded, and tells the model about [B#]', () => {
    const file = buildCaseFile(detention(), 'es');
    expect(caseFileToMarkdown(file, 'es')).not.toContain('Antecedentes de la biblioteca');
    const source = {
      chunkId: 'doc-1#0',
      docId: 'doc-1',
      title: 'Informe sintético',
      organization: 'Organismo de Ejemplo',
      section: 'Prueba',
      documentType: 'Informe',
      docSymbol: 'X/TEST/2',
      language: 'ES' as const,
      year: 2022,
      publicationDate: '2022',
      page: 4,
      text: 'Pasaje sintético sobre detenciones.',
      score: 1,
      sourceUrl: 'https://example.org/x.pdf',
    };
    const markdown = caseFileToMarkdown(file, 'es', [source]);
    expect(markdown).toContain('## 11. Antecedentes de la biblioteca');
    expect(markdown).toContain('- **[B1]** Organismo de Ejemplo, *Informe sintético* (X/TEST/2), 2022, p. 4, https://example.org/x.pdf');

    const [system, user] = draftingMessages('# Borrador', 'LP-7K2M-Q9TR', 'es', '[B1] Organismo de Ejemplo…');
    expect(system!.content).toContain('[B#]');
    expect(user!.content).toMatch(/# Borrador[\s\S]*\[B1\] Organismo de Ejemplo/);
    expect(draftingMessages('# Borrador', 'LP-7K2M-Q9TR', 'es')[0]!.content).not.toContain('[B#]');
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

  it('rejects an answer the server breaks off with an error frame, keeping the partial text visible', async () => {
    const sse = (...frames: string[]) =>
      new Response(frames.map((f) => `data: ${f}\n\n`).join(''), { headers: { 'Content-Type': 'text/event-stream' } });
    const delta = (content: string) => JSON.stringify({ choices: [{ delta: { content } }] });
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    const seen: string[] = [];
    const chat = () =>
      streamChat({
        endpoint: 'http://127.0.0.1:8300/v1',
        model: 'local',
        apiKey: '',
        messages: [{ role: 'user', content: '¿Qué pasó?' }],
        signal: new AbortController().signal,
        onText: (text) => seen.push(text),
      });

    fetchSpy.mockResolvedValueOnce(sse(delta('Según el testimonio del caso'), JSON.stringify({ error: { message: 'Provider unavailable' } })));
    await expect(chat()).rejects.toMatchObject({ code: 'interrupted', detail: 'Provider unavailable' });
    expect(seen).toEqual(['Según el testimonio del caso']);

    fetchSpy.mockResolvedValueOnce(sse(delta('Según el testimonio '), delta('del caso.'), '[DONE]'));
    await expect(chat()).resolves.toBe('Según el testimonio del caso.');
    fetchSpy.mockRestore();
  });
});
