import { INSTRUMENTS, type Question } from '@legalpuente/schema';
import { describe, expect, it } from 'vitest';
import { EMPTY_WORK } from '../model';
import { answerText, appendNote, extensionFor, formatDay, humanSize, previewKind, tableCell, tallySection, withGroup } from './format';

const questions = Object.values(INSTRUMENTS).flatMap((i) => i.sections.flatMap((s) => s.questions));
const single = questions.find((q): q is Extract<Question, { input: 'single' }> => q.input === 'single')!;
const table = questions.find(
  (q): q is Extract<Question, { input: 'table' }> => q.input === 'table' && q.columns.some((c) => c.input === 'choice' && c.choices?.length),
)!;

describe('case formatting', () => {
  it('formats calendar dates without time-zone drift', () => {
    expect(formatDay('2018-07-01', 'es')).toBe('1 de julio de 2018');
    expect(formatDay('2018-07-01', 'en')).toBe('July 1, 2018');
  });

  it('labels choices and appends specify text', () => {
    const choice = single.choices[0]!;
    expect(answerText(single, { kind: 'choice', values: [choice.value], specify: { [choice.value]: ' detalle ' } }, 'es')).toBe(
      `${choice.label.es}: detalle`,
    );
    expect(answerText(single, { kind: 'choice', values: ['unknown_value'] }, 'en')).toBe('unknown_value');
  });

  it('resolves choice cells in tables to labels', () => {
    const col = table.columns.find((c) => c.input === 'choice')!;
    const ch = col.choices![0]!;
    expect(tableCell(table, col.id, ch.value, 'en')).toBe(ch.label.en);
  });

  it('declined answers read as the reason', () => {
    expect(answerText(single, { kind: 'declined', reason: 'dont_remember' }, 'es')).toBe('No recuerda');
  });

  it('counts only questions shown by showIf', () => {
    const base = INSTRUMENTS.detention.sections.find((s) => s.questions.length >= 2)!;
    const [first, second] = base.questions;
    const section = { ...base, questions: [first!, { ...second!, showIf: { question: first!.id, answered: true as const } }] };
    expect(tallySection(section, {})).toMatchObject({ answered: 0, total: 1 });
    expect(tallySection(section, { [first!.id]: { kind: 'text', text: 'x' } })).toMatchObject({ answered: 1, total: 2 });
  });

  it('sizes, extensions and previews', () => {
    expect(humanSize(512, 'en')).toBe('512 B');
    expect(humanSize(1536, 'en')).toBe('1.5 KB');
    expect(extensionFor('image/jpeg')).toBe('jpg');
    expect(extensionFor('application/vnd.ms-excel.weird')).toBe('bin');
    expect(previewKind('application/pdf')).toBe('pdf');
    expect(previewKind('image/heic')).toBe('none');
  });

  it('appends dated, signed notes', () => {
    const at = new Date('2026-12-03T10:15:00Z');
    expect(appendNote('', { at, email: 'a@org', label: 'Rechazado', text: ' fuera de mandato ' })).toBe(
      '[2026-12-03 10:15 UTC · a@org] Rechazado: fuera de mandato',
    );
    expect(appendNote('previo\n', { at, email: 'a@org', label: 'X', text: 'y' })).toBe('previo\n\n[2026-12-03 10:15 UTC · a@org] X: y');
  });

  it('adds a group once', () => {
    const w = withGroup(EMPTY_WORK, ' El Chipote ');
    expect(w.groups).toEqual(['El Chipote']);
    expect(withGroup(w, 'El Chipote')).toBe(w);
  });
});
