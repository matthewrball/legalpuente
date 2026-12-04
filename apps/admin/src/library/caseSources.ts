/**
 * The open cases as a source for Ask, entirely in this tab: each answered question of a decrypted testimony is a
 * passage, ranked against the question with BM25 in memory. Nothing is indexed on disk or sent to the library
 * service; only the passages chosen for a question go to the local model, with the question. Identity sheets are
 * never part of it (they open separately, one at a time).
 */
import { isRespondentQuestion, isVisible, tr, type BrainPassage, type Locale } from '@legalpuente/schema';
import { STATUS_LABEL } from '../case/strings';
import { answerText, withTeamTranscripts } from '../draft/caseFile';
import type { OpenedCase } from '../model';
import { searchTerms } from '../similarity';

/** One answered question of one case. */
export interface CasePassage {
  id: string;
  code: string;
  /** Question reference ("D.1") and its prompt. */
  ref: string;
  prompt: string;
  /** "D. Detención" */
  section: string;
  category: string;
  text: string;
}

/** A numbered source of an answer: a passage of an open case or of the public library. */
export type AskSource = { kind: 'case'; passage: CasePassage } | { kind: 'library'; passage: BrainPassage };

/** Case passages sent with a question, and at most this many from one case. */
export const CASE_PASSAGES = 6;
const PER_CASE = 3;
/** Cases listed in the overview: urgent ones first, then the newest. */
export const OVERVIEW_CASES = 80;

export const CASE_CODE = /\bLP-[0-9A-Z]{4}-[0-9A-Z]{4}\b/g;

const T = {
  es: {
    notes: 'Notas del equipo',
    received: (d: string) => `recibido ${d}`,
    urgent: 'urgente',
    groups: (g: string) => `grupos: ${g}`,
    addition: (code: string) => `información añadida a ${code}`,
    more: (listed: number, total: number, urgent: number) =>
      `LISTA INCOMPLETA: aparecen ${listed} de ${total} casos abiertos (primero los urgentes, luego los más recientes); ${total - listed} no aparecen${urgent > listed ? `, entre ellos ${urgent - listed} urgentes` : ''}. Toda respuesta sobre la lista completa debe decirlo.`,
  },
  en: {
    notes: 'Team notes',
    received: (d: string) => `received ${d}`,
    urgent: 'urgent',
    groups: (g: string) => `groups: ${g}`,
    addition: (code: string) => `information added to ${code}`,
    more: (listed: number, total: number, urgent: number) =>
      `INCOMPLETE LIST: ${listed} of ${total} open cases are listed (urgent first, then newest); ${total - listed} are not${urgent > listed ? `, ${urgent - listed} of them urgent` : ''}. Any answer about the whole list must say so.`,
  },
};

/** Plural and accent folding good enough for Spanish and English ("detenciones" → "detencion"). */
const stem = (term: string) => (term.length > 4 ? term.replace(/(es|s)$/, '') : term);
const terms = (text: string) => searchTerms(text).map(stem);

const passageCache = new WeakMap<OpenedCase, Map<Locale, CasePassage[]>>();

/** Every answered respondent question of a case, with the team's transcripts filled in, plus the team's notes. */
export function casePassages(item: OpenedCase, locale: Locale): CasePassage[] {
  let byLocale = passageCache.get(item);
  const cached = byLocale?.get(locale);
  if (cached) return cached;
  const { answers } = withTeamTranscripts(item.testimony, item.work.transcripts);
  const category = item.category ? tr(item.category.label, locale) : item.testimony.categoryId;
  const out: CasePassage[] = [];
  for (const section of item.instrument.sections) {
    if ((section.audience ?? 'respondent') !== 'respondent') continue;
    for (const question of section.questions) {
      if (!isRespondentQuestion(question) || !isVisible(question, answers)) continue;
      const answer = answers[question.id];
      // Declined, skipped, or a recording nobody has transcribed yet: nothing to quote.
      if (!answer || answer.kind === 'declined' || (answer.kind === 'text' && !answer.text.trim())) continue;
      const text = answerText(question, answer, locale);
      if (!text) continue;
      out.push({
        id: `${item.code}:${question.id}`,
        code: item.code,
        ref: question.ref,
        prompt: tr(question.prompt, locale),
        section: `${section.id}. ${tr(section.title, locale)}`,
        category,
        text,
      });
    }
  }
  const notes = item.work.notes.trim();
  if (notes) {
    const label = T[locale].notes;
    out.push({ id: `${item.code}:notes`, code: item.code, ref: label, prompt: label, section: label, category, text: notes });
  }
  if (!byLocale) passageCache.set(item, (byLocale = new Map()));
  byLocale.set(locale, out);
  return out;
}

interface Indexed {
  passage: CasePassage;
  tf: Map<string, number>;
  length: number;
}

interface CaseIndex {
  docs: Indexed[];
  df: Map<string, number>;
  avgLength: number;
}

const indexCache = new WeakMap<readonly OpenedCase[], Map<Locale, CaseIndex>>();

function indexOf(cases: readonly OpenedCase[], locale: Locale): CaseIndex {
  let byLocale = indexCache.get(cases);
  const cached = byLocale?.get(locale);
  if (cached) return cached;
  const docs: Indexed[] = [];
  const df = new Map<string, number>();
  for (const item of cases) {
    for (const passage of casePassages(item, locale)) {
      // The answer counts fully; the question's own words help a little ("¿dónde lo detuvieron?").
      const tf = new Map<string, number>();
      for (const t of terms(passage.text)) tf.set(t, (tf.get(t) ?? 0) + 1);
      for (const t of terms(passage.prompt)) tf.set(t, (tf.get(t) ?? 0) + 0.5);
      for (const t of tf.keys()) df.set(t, (df.get(t) ?? 0) + 1);
      docs.push({ passage, tf, length: [...tf.values()].reduce((a, b) => a + b, 0) });
    }
  }
  const index = { docs, df, avgLength: docs.reduce((a, d) => a + d.length, 0) / Math.max(1, docs.length) };
  if (!byLocale) indexCache.set(cases, (byLocale = new Map()));
  byLocale.set(locale, index);
  return index;
}

/**
 * The case passages that best match `query` (BM25), at most `PER_CASE` from one case. A case code in the query
 * ("resuma LP-ZDRK-4SRH") brings that case's longest answers first.
 */
export function searchCases(cases: readonly OpenedCase[], query: string, locale: Locale, k = CASE_PASSAGES): CasePassage[] {
  const { docs, df, avgLength } = indexOf(cases, locale);
  const named = new Set(query.toUpperCase().match(CASE_CODE) ?? []);
  const wanted = [...new Set(terms(query))];
  const n = docs.length;
  const scored: { passage: CasePassage; score: number }[] = [];
  for (const d of docs) {
    let score = 0;
    for (const t of wanted) {
      const f = d.tf.get(t);
      if (!f) continue;
      const idf = Math.log(1 + (n - df.get(t)! + 0.5) / (df.get(t)! + 0.5));
      score += (idf * f * 2.2) / (f + 1.2 * (0.25 + (0.75 * d.length) / avgLength));
    }
    if (named.has(d.passage.code)) score += 5 + Math.min(d.passage.text.length, 2000) / 1000;
    if (score > 0) scored.push({ passage: d.passage, score });
  }
  scored.sort((a, b) => b.score - a.score);
  const perCase = new Map<string, number>();
  const out: CasePassage[] = [];
  for (const { passage } of scored) {
    const used = perCase.get(passage.code) ?? 0;
    if (used >= PER_CASE) continue;
    perCase.set(passage.code, used + 1);
    out.push(passage);
    if (out.length >= k) break;
  }
  return out;
}

/**
 * One line per open case (code, type, received, status, urgency, groups), for questions about the whole list.
 * Past `OVERVIEW_CASES`, urgent cases come first, then the newest, and the overview says plainly what it leaves out.
 */
export function caseOverview(cases: readonly OpenedCase[], locale: Locale): string {
  const t = T[locale];
  const day = new Intl.DateTimeFormat(locale, { dateStyle: 'medium' });
  const ordered = [...cases].sort(
    (a, b) => Number(b.testimony.urgent) - Number(a.testimony.urgent) || b.record.receivedAt.localeCompare(a.record.receivedAt),
  );
  const lines = ordered.slice(0, OVERVIEW_CASES).map((c) => {
    const parts = [
      c.code,
      c.category ? tr(c.category.label, locale) : c.testimony.categoryId,
      t.received(day.format(new Date(c.record.receivedAt))),
      STATUS_LABEL[locale][c.record.status],
      c.testimony.urgent ? t.urgent : null,
      c.work.groups.length ? t.groups(c.work.groups.join(', ')) : null,
      c.record.appendsTo ? t.addition(c.record.appendsTo) : null,
    ];
    return `- ${parts.filter(Boolean).join(' · ')}`;
  });
  if (cases.length > OVERVIEW_CASES) {
    const urgent = cases.filter((c) => c.testimony.urgent).length;
    lines.push(t.more(OVERVIEW_CASES, cases.length, urgent));
  }
  return lines.join('\n');
}
