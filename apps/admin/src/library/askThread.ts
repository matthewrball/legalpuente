/**
 * The Ask conversation, outside React so it survives moving between Ask and Library (an answer keeps writing in
 * the background). Memory only: gone on reload, cleared when the portal locks, since it holds passages of the
 * open cases. Nothing is stored or sent anywhere but the brain and the local model on this computer.
 */
import { BRAIN_EMBED_CHARS, type BrainFilters, type Locale } from '@legalpuente/schema';
import { useSyncExternalStore } from 'react';
import { LocalModelError, streamChat } from '../draft/localModel';
import { asLocalModelError } from '../draft/LocalModelSettings';
import type { OpenedCase } from '../model';
import { ASK_PASSAGES, ASK_PASSAGES_WITH_CASES, askMessages, HISTORY_TURNS, retrievalQuery } from './ask';
import { brainSearch, BrainError } from './brainClient';
import { brainEmbedder, caseOverview, embedCases, searchCases, type AskSource, type EmbedTexts } from './caseSources';

export type AskPhase = 'searching' | 'generating' | 'done' | 'stopped' | 'empty' | 'error';

/** Where a question looks for its sources. */
export interface AskScope {
  cases: boolean;
  library: boolean;
  /** Library filters (section, organization, language, years). */
  filters: BrainFilters | undefined;
}

export interface AskTurn {
  id: number;
  question: string;
  scope: AskScope;
  phase: AskPhase;
  sources: AskSource[];
  text: string;
  error: BrainError | LocalModelError | null;
  /** The library could not be searched, but the open cases answered. */
  libraryError: BrainError | null;
  /** How the open cases were searched: by meaning and words, or by words alone when the brain could not embed. */
  caseSearch: 'meaning' | 'words' | null;
  /** When the sources came back and the model was asked (for the elapsed time while it reasons). */
  askedAt: number | null;
}

interface ThreadState {
  turns: readonly AskTurn[];
  /** The turn whose sources the panel shows. */
  selected: number | null;
}

const EMPTY: ThreadState = { turns: [], selected: null };
let state: ThreadState = EMPTY;
let nextId = 1;
let controller: AbortController | null = null;
const listeners = new Set<() => void>();

const emit = (next: ThreadState) => {
  state = next;
  for (const l of listeners) l();
};

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

const patch = (id: number, changes: Partial<AskTurn>) =>
  emit({ ...state, turns: state.turns.map((t) => (t.id === id ? { ...t, ...changes } : t)) });

export function useAskThread(): ThreadState {
  return useSyncExternalStore(subscribe, () => state);
}

export const isBusy = (turn: AskTurn | undefined) => turn?.phase === 'searching' || turn?.phase === 'generating';

export function selectTurn(id: number): void {
  if (state.selected !== id) emit({ ...state, selected: id });
}

/** Stops the answer being written; its partial text stays. */
export function stopAsking(): void {
  controller?.abort();
}

/** A new conversation: stops any answer and forgets every turn. */
export function clearAskThread(): void {
  controller?.abort();
  controller = null;
  emit(EMPTY);
}

export interface AskInput {
  question: string;
  scope: AskScope;
  /** The decrypted open cases (searched in memory when the scope includes them). */
  cases: readonly OpenedCase[];
  brainEndpoint: string;
  model: { endpoint: string; model: string; apiKey: string };
  locale: Locale;
}

/** Case passages for the question: by meaning and words when the brain can embed, by words alone when it cannot. */
async function findInCases(
  cases: readonly OpenedCase[],
  query: string,
  locale: Locale,
  embed: EmbedTexts,
  signal: AbortSignal,
): Promise<{ sources: AskSource[]; caseSearch: 'meaning' | 'words' }> {
  let queryVector: Float32Array | undefined;
  try {
    await embedCases(cases, locale, embed);
    [queryVector] = await embed('query', [query.slice(0, BRAIN_EMBED_CHARS)], signal);
  } catch (e) {
    if (signal.aborted) throw e;
  }
  const passages = searchCases(cases, query, locale, { queryVector });
  return { sources: passages.map((passage) => ({ kind: 'case', passage })), caseSearch: queryVector ? 'meaning' : 'words' };
}

/** Finds sources for the question in the open cases and the library, then streams the cited answer into a new turn. */
export async function ask(input: AskInput): Promise<void> {
  controller?.abort();
  const abort = new AbortController();
  controller = abort;
  const answered = state.turns.filter((t) => t.phase === 'done' && t.text.trim());
  const previous = state.turns.at(-1);
  const id = nextId++;
  const { scope, cases, locale } = input;
  emit({
    turns: [
      ...state.turns,
      {
        id,
        question: input.question.trim(),
        scope,
        phase: 'searching',
        sources: [],
        text: '',
        error: null,
        libraryError: null,
        caseSearch: null,
        askedAt: null,
      },
    ],
    selected: id,
  });
  try {
    const query = retrievalQuery(input.question, previous?.question);
    const useCases = scope.cases && cases.length > 0;
    const findInLibrary = async (): Promise<{ sources: AskSource[]; error: BrainError | null }> => {
      if (!scope.library) return { sources: [], error: null };
      try {
        const k = useCases ? ASK_PASSAGES_WITH_CASES : ASK_PASSAGES;
        const passages = await brainSearch(input.brainEndpoint, { query, k, filters: scope.filters }, abort.signal);
        return { sources: passages.map((passage) => ({ kind: 'library', passage })), error: null };
      } catch (e) {
        // With the cases in scope, a library that is down only narrows the answer; alone, it is the error.
        if (!useCases || abort.signal.aborted || !(e instanceof BrainError)) throw e;
        return { sources: [], error: e };
      }
    };
    const [fromCases, fromLibrary] = await Promise.all([
      useCases ? findInCases(cases, query, locale, brainEmbedder(input.brainEndpoint), abort.signal) : null,
      findInLibrary(),
    ]);
    if (abort.signal.aborted) return patch(id, { phase: 'stopped' });
    const sources = [...(fromCases?.sources ?? []), ...fromLibrary.sources];
    const found = { sources, libraryError: fromLibrary.error, caseSearch: fromCases?.caseSearch ?? null };
    // The overview alone can answer questions about the list ("¿cuáles son urgentes?"), so a case scope always asks.
    if (!sources.length && !useCases) return patch(id, { ...found, phase: 'empty' });
    patch(id, { ...found, phase: 'generating', askedAt: Date.now() });
    const history = answered.slice(-HISTORY_TURNS).map((t) => ({ question: t.question, answer: t.text }));
    await streamChat({
      ...input.model,
      messages: askMessages(input.question, sources, locale, { history, overview: useCases ? caseOverview(cases, locale) : '' }),
      signal: abort.signal,
      onText: (text) => patch(id, { text }),
    });
    patch(id, { phase: 'done' });
  } catch (e) {
    const aborted = abort.signal.aborted || (e instanceof BrainError && e.code === 'aborted') || (e instanceof LocalModelError && e.code === 'aborted');
    // The library client throws only BrainError; anything else came from the local model.
    if (aborted) patch(id, { phase: 'stopped' });
    else patch(id, { phase: 'error', error: e instanceof BrainError ? e : asLocalModelError(e) });
  } finally {
    if (controller === abort) controller = null;
  }
}
