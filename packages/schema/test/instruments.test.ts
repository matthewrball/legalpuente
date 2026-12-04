import { describe, expect, it } from 'vitest';
import {
  IDENTITY_SHEET,
  INSTRUMENTS,
  INSTRUMENT_IDS,
  VIOLATION_CATEGORIES,
  respondentSections,
  type Instrument,
  type Localized,
  type Question,
} from '../src';

const instruments = Object.values(INSTRUMENTS) as Instrument[];

function* localizedIn(value: unknown, path: string): Generator<[string, Localized]> {
  if (Array.isArray(value)) {
    for (const [i, v] of value.entries()) yield* localizedIn(v, `${path}[${i}]`);
  } else if (value && typeof value === 'object') {
    const keys = Object.keys(value);
    if (keys.length === 2 && keys.includes('es') && keys.includes('en')) {
      yield [path, value as Localized];
      return;
    }
    for (const [k, v] of Object.entries(value)) yield* localizedIn(v, `${path}.${k}`);
  }
}

describe('instruments', () => {
  it('registers every instrument id under its own key', () => {
    expect(Object.keys(INSTRUMENTS).sort()).toEqual([...INSTRUMENT_IDS].sort());
    for (const [key, instrument] of Object.entries(INSTRUMENTS)) expect(instrument.id).toBe(key);
  });

  it('has non-empty Spanish and English for every piece of text', () => {
    const missing: string[] = [];
    for (const instrument of instruments) {
      for (const [path, text] of localizedIn(instrument, instrument.id)) {
        if (!text.es.trim() || !text.en.trim()) missing.push(path);
      }
    }
    expect(missing).toEqual([]);
  });

  it('uses globally unique question ids prefixed by the instrument id', () => {
    const seen = new Map<string, string>();
    for (const q of IDENTITY_SHEET) seen.set(q.id, 'identity');
    for (const instrument of instruments) {
      for (const section of instrument.sections) {
        for (const q of section.questions) {
          expect(q.id.startsWith(`${instrument.id}.`), q.id).toBe(true);
          expect(seen.has(q.id), `duplicate ${q.id}`).toBe(false);
          seen.set(q.id, instrument.id);
        }
      }
    }
  });

  it('keeps choice values unique and stable-looking within each question', () => {
    const bad: string[] = [];
    const check = (owner: string, values: string[]) => {
      if (new Set(values).size !== values.length) bad.push(`${owner}: duplicate values`);
      for (const v of values) if (!/^[a-z0-9_]+$/.test(v)) bad.push(`${owner}: "${v}"`);
    };
    for (const instrument of instruments) {
      for (const section of instrument.sections) {
        for (const q of section.questions) {
          if (q.input === 'single' || q.input === 'multi') check(q.id, q.choices.map((c) => c.value));
          if (q.input === 'table') {
            for (const col of q.columns) if (col.choices) check(`${q.id}/${col.id}`, col.choices.map((c) => c.value));
          }
        }
      }
      check(`${instrument.id} consent`, instrument.consent.map((c) => c.id));
    }
    expect(bad).toEqual([]);
  });

  it('only conditions on earlier questions and existing choice values', () => {
    const problems: string[] = [];
    for (const instrument of instruments) {
      const earlier = new Map<string, Question>();
      for (const section of instrument.sections) {
        for (const q of section.questions) {
          const conditions = q.showIf ? ('any' in q.showIf ? q.showIf.any : [q.showIf]) : [];
          for (const c of conditions) {
            if ('any' in c) continue;
            const target = earlier.get(c.question);
            if (!target) problems.push(`${q.id} → unknown or later ${c.question}`);
            else if ('is' in c) {
              const values = target.input === 'single' || target.input === 'multi' ? target.choices.map((x) => x.value) : [];
              if (!values.includes(c.is)) problems.push(`${q.id} → ${c.question} has no "${c.is}"`);
            }
          }
          earlier.set(q.id, q);
        }
      }
    }
    expect(problems).toEqual([]);
  });

  it('leaves respondent material in every instrument and hides staff fields', () => {
    for (const instrument of instruments) {
      const sections = respondentSections(instrument);
      expect(sections.length, instrument.id).toBeGreaterThan(5);
      for (const s of sections) for (const q of s.questions) expect(q.audience ?? 'respondent').toBe('respondent');
    }
  });

  it('never offers «No sabe» or «No recuerda»: «Prefiero no responder» is the only opt-out', () => {
    const found: string[] = [];
    const check = (owner: string, choices: readonly { value: string; label: Localized }[]) => {
      for (const c of choices) {
        if (/^(unknown|dont_know|dont_remember)$/.test(c.value) || /^no (sabe|sé|recuerd)/i.test(c.label.es)) {
          found.push(`${owner}: ${c.value}`);
        }
      }
    };
    for (const q of [...IDENTITY_SHEET, ...instruments.flatMap((i) => i.sections.flatMap((s) => s.questions))]) {
      if (q.input === 'single' || q.input === 'multi') check(q.id, q.choices);
      if (q.input === 'table') for (const col of q.columns) if (col.choices) check(`${q.id}/${col.id}`, col.choices);
    }
    expect(found).toEqual([]);
  });

  it('asks for internal-use and evidence consent in every instrument, since the PWA gates on both', () => {
    for (const instrument of instruments) {
      const ids = instrument.consent.map((c) => c.id);
      expect(ids, instrument.id).toContain('internal_use');
      expect(ids, instrument.id).toContain('receive_evidence');
    }
  });

  it('routes every violation category to a registered instrument', () => {
    for (const c of VIOLATION_CATEGORIES) expect(INSTRUMENTS[c.instrument]).toBeDefined();
    expect(new Set(VIOLATION_CATEGORIES.map((c) => c.id)).size).toBe(VIOLATION_CATEGORIES.length);
  });
});
