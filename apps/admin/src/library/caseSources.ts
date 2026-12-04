/**
 * The open cases as a source for Ask, entirely in this tab: each answered question of a decrypted testimony is a
 * passage, ranked against the question by its words (BM25) and by its meaning (multilingual-e5 vectors), fused by
 * rank. The vectors come from the brain on this computer, which embeds and forgets; they are kept only in this
 * tab's memory, tied to the decrypted case, and go when the portal locks. Nothing is indexed on disk. Only the
 * passages chosen for a question go to the local model, with the question. Identity sheets are never part of it
 * (they open separately, one at a time).
 */
import { BRAIN_EMBED_CHARS, isRespondentQuestion, isVisible, tr, type BrainPassage, type Locale } from '@legalpuente/schema';
import { STATUS_LABEL } from '../case/strings';
import { answerText, withTeamTranscripts } from '../draft/caseFile';
import type { OpenedCase } from '../model';
import { searchTerms } from '../similarity';
import { brainEmbed } from './brainClient';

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

/** Term counts of a passage for BM25. */
interface Bag {
  tf: Map<string, number>;
  length: number;
}

interface Indexed {
  passage: CasePassage;
  /** The case, and the passage's position among its passages (for its vectors). */
  item: OpenedCase;
  at: number;
  /** The answer's words alone, and with the question's words at half weight ("¿dónde lo detuvieron?"). */
  answer: Bag;
  withPrompt: Bag;
}

interface Collection {
  df: Map<string, number>;
  avgLength: number;
}

interface CaseIndex {
  docs: Indexed[];
  answer: Collection;
  withPrompt: Collection;
}

const indexCache = new WeakMap<readonly OpenedCase[], Map<Locale, CaseIndex>>();

function bag(weighted: [string[], number][]): Bag {
  const tf = new Map<string, number>();
  for (const [words, weight] of weighted) for (const t of words) tf.set(t, (tf.get(t) ?? 0) + weight);
  return { tf, length: [...tf.values()].reduce((a, b) => a + b, 0) };
}

function collection(bags: Bag[]): Collection {
  const df = new Map<string, number>();
  for (const b of bags) for (const t of b.tf.keys()) df.set(t, (df.get(t) ?? 0) + 1);
  return { df, avgLength: bags.reduce((a, b) => a + b.length, 0) / Math.max(1, bags.length) };
}

function indexOf(cases: readonly OpenedCase[], locale: Locale): CaseIndex {
  let byLocale = indexCache.get(cases);
  const cached = byLocale?.get(locale);
  if (cached) return cached;
  const docs: Indexed[] = [];
  for (const item of cases) {
    casePassages(item, locale).forEach((passage, at) => {
      const answerTerms = terms(passage.text);
      docs.push({
        passage,
        item,
        at,
        answer: bag([[answerTerms, 1]]),
        withPrompt: bag([
          [answerTerms, 1],
          [terms(passage.prompt), 0.5],
        ]),
      });
    });
  }
  const index = { docs, answer: collection(docs.map((d) => d.answer)), withPrompt: collection(docs.map((d) => d.withPrompt)) };
  if (!byLocale) indexCache.set(cases, (byLocale = new Map()));
  byLocale.set(locale, index);
  return index;
}

/** Embeds one batch on this computer: one L2-normalized vector per text (e5 treats questions and passages apart). */
export type EmbedTexts = (kind: 'query' | 'passage', texts: string[], signal?: AbortSignal) => Promise<Float32Array[]>;

/** `EmbedTexts` through the brain's `/embed`, which keeps nothing. */
export function brainEmbedder(endpoint: string): EmbedTexts {
  return async (kind, texts, signal) => {
    const { dims, vectors } = await brainEmbed(endpoint, { kind, texts }, signal);
    return texts.map((_, i) => vectors.subarray(i * dims, (i + 1) * dims));
  };
}

/** Characters per embedded piece: e5 reads about 512 tokens, so a long narrative is embedded in pieces. */
const WINDOW = 900;
/** Pieces per /embed call, and characters (the brain takes 64 texts of 2,000 characters, 256 KB). */
const BATCH_TEXTS = 32;
const BATCH_CHARS = 48_000;

/** The pieces of an answer to embed, each led by its question so a short answer ("Vivienda") keeps its meaning. */
function windows(passage: CasePassage): string[] {
  const pieces: string[] = [];
  let current = '';
  for (const sentence of passage.text.split(/(?<=[.!?…])\s+|\n+/)) {
    if (current && current.length + sentence.length + 1 > WINDOW) {
      pieces.push(current);
      current = '';
    }
    current = current ? `${current} ${sentence}` : sentence;
    while (current.length > WINDOW) {
      pieces.push(current.slice(0, WINDOW));
      current = current.slice(WINDOW);
    }
  }
  if (current.trim()) pieces.push(current);
  return pieces.map((piece) => `${passage.prompt}\n${piece}`.slice(0, BRAIN_EMBED_CHARS));
}

/** For each passage of a case, the vectors of its pieces. */
type CaseVectors = Float32Array[][];

// One set per unlocked session: `stopCaseEmbedding` aborts the session's jobs and starts empty ones.
let session = new AbortController();
let vectorJobs = new WeakMap<OpenedCase, Map<Locale, Promise<CaseVectors>>>();
let readyVectors = new WeakMap<OpenedCase, Map<Locale, CaseVectors>>();

/**
 * Called when the portal locks: aborts the batch in flight, sends no further batch, writes no late vectors, and
 * forgets every vector, so neither decrypted text nor anything derived from it outlives the lock in this module.
 */
export function stopCaseEmbedding(): void {
  session.abort();
  session = new AbortController();
  vectorJobs = new WeakMap();
  readyVectors = new WeakMap();
}

function slot<T>(map: WeakMap<OpenedCase, Map<Locale, T>>, item: OpenedCase): Map<Locale, T> {
  let byLocale = map.get(item);
  if (!byLocale) map.set(item, (byLocale = new Map()));
  return byLocale;
}

async function embedAll(cases: readonly OpenedCase[], locale: Locale, embed: EmbedTexts, signal: AbortSignal): Promise<CaseVectors[]> {
  const texts: string[] = [];
  const owners: { c: number; p: number }[] = [];
  const out: CaseVectors[] = cases.map((item, c) =>
    casePassages(item, locale).map((passage, p) => {
      for (const piece of windows(passage)) {
        texts.push(piece);
        owners.push({ c, p });
      }
      return [];
    }),
  );
  for (let start = 0; start < texts.length; ) {
    signal.throwIfAborted();
    let end = start;
    let chars = 0;
    while (end < texts.length && end - start < BATCH_TEXTS && (end === start || chars + texts[end]!.length <= BATCH_CHARS)) {
      chars += texts[end]!.length;
      end++;
    }
    const vectors = await embed('passage', texts.slice(start, end), signal);
    signal.throwIfAborted();
    vectors.forEach((v, j) => {
      const { c, p } = owners[start + j]!;
      out[c]![p]!.push(v);
    });
    start = end;
  }
  return out;
}

/**
 * Embeds the answers of every open case that has no vectors yet. The vectors stay in this tab's memory, tied to
 * the decrypted case object and to the unlocked session; `stopCaseEmbedding` drops them when the portal locks.
 * Concurrent calls share the work; a failed run is retried by the next call.
 */
export async function embedCases(cases: readonly OpenedCase[], locale: Locale, embed: EmbedTexts): Promise<void> {
  const { signal } = session;
  const jobs = vectorJobs;
  const ready = readyVectors;
  const missing = cases.filter((item) => !jobs.get(item)?.has(locale));
  if (missing.length) {
    const job = embedAll(missing, locale, embed, signal);
    missing.forEach((item, i) => {
      const own = job.then((all) => all[i]!);
      slot(jobs, item).set(locale, own);
      own.then(
        (vectors) => {
          if (!signal.aborted) slot(ready, item).set(locale, vectors);
        },
        () => {
          if (jobs.get(item)?.get(locale) === own) jobs.get(item)!.delete(locale);
        },
      );
    });
  }
  await Promise.all(cases.map((item) => jobs.get(item)?.get(locale)));
}

export interface CaseSearchOptions {
  k?: number;
  /** The question embedded as a query. Without it, or for cases not embedded yet, the search goes by words only. */
  queryVector?: Float32Array;
}

/** Rank fusion as in the library search: each ranking adds 1 / (60 + rank) for its first 40 passages. */
const RRF_K = 60;
const CANDIDATES = 40;

function dot(a: Float32Array, b: Float32Array): number {
  let sum = 0;
  for (let i = 0; i < a.length; i++) sum += a[i]! * b[i]!;
  return sum;
}

/**
 * The case passages that best match `query`, by words (BM25) and, with `queryVector`, by meaning (the closest piece
 * of each answer), fused by rank; at most `PER_CASE` from one case. A case code in the query ("resuma
 * LP-ZDRK-4SRH") brings that case first, its longest answers leading.
 */
export function searchCases(
  cases: readonly OpenedCase[],
  query: string,
  locale: Locale,
  { k = CASE_PASSAGES, queryVector }: CaseSearchOptions = {},
): CasePassage[] {
  const index = indexOf(cases, locale);
  const { docs } = index;
  const named = new Set(query.toUpperCase().match(CASE_CODE) ?? []);
  const wanted = [...new Set(terms(query))];
  const n = docs.length;
  const fused = new Map<Indexed, number>();
  const fuse = (ranking: { d: Indexed; score: number }[]) => {
    ranking.sort((a, b) => b.score - a.score);
    ranking.slice(0, CANDIDATES).forEach(({ d }, rank) => fused.set(d, (fused.get(d) ?? 0) + 1 / (RRF_K + rank + 1)));
  };

  // With meaning in play, the question's words are left to it (each answer is embedded with its question), so a
  // common prompt word ("¿Qué pasó?") does not outrank an answer that means what was asked. Words then score the
  // answers themselves: names, places, vehicles, institutions.
  const view = queryVector ? 'answer' : 'withPrompt';
  const { df, avgLength } = index[view];
  const byWords: { d: Indexed; score: number }[] = [];
  for (const d of docs) {
    const { tf, length } = d[view];
    let score = 0;
    for (const t of wanted) {
      const f = tf.get(t);
      if (!f) continue;
      const idf = Math.log(1 + (n - df.get(t)! + 0.5) / (df.get(t)! + 0.5));
      score += (idf * f * 2.2) / (f + 1.2 * (0.25 + (0.75 * length) / avgLength));
    }
    if (score > 0) byWords.push({ d, score });
  }
  fuse(byWords);

  if (queryVector) {
    const byMeaning: { d: Indexed; score: number }[] = [];
    for (const d of docs) {
      const pieces = readyVectors.get(d.item)?.get(locale)?.[d.at];
      if (!pieces?.length) continue;
      let best = -Infinity;
      for (const v of pieces) if (v.length === queryVector.length) best = Math.max(best, dot(queryVector, v));
      if (best > -Infinity) byMeaning.push({ d, score: best });
    }
    fuse(byMeaning);
  }

  for (const d of docs) {
    if (named.has(d.passage.code)) fused.set(d, (fused.get(d) ?? 0) + 1 + Math.min(d.passage.text.length, 2000) / 100_000);
  }

  const perCase = new Map<string, number>();
  const out: CasePassage[] = [];
  for (const [d] of [...fused].sort((a, b) => b[1] - a[1])) {
    const used = perCase.get(d.passage.code) ?? 0;
    if (used >= PER_CASE) continue;
    perCase.set(d.passage.code, used + 1);
    out.push(d.passage);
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
