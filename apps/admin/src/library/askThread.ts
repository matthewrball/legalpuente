/**
 * The Ask conversation, outside React so it survives moving between Ask and Library (an answer keeps writing in
 * the background). Memory only: gone on reload, cleared when the portal locks. Nothing is stored or sent
 * anywhere but the library and the local model on this computer.
 */
import type { BrainFilters, BrainPassage, Locale } from '@legalpuente/schema';
import { useSyncExternalStore } from 'react';
import { LocalModelError, streamChat } from '../draft/localModel';
import { asLocalModelError } from '../draft/LocalModelSettings';
import { ASK_PASSAGES, HISTORY_TURNS, libraryMessages, retrievalQuery } from './ask';
import { brainSearch, BrainError } from './brainClient';

export type AskPhase = 'searching' | 'generating' | 'done' | 'stopped' | 'empty' | 'error';

export interface AskTurn {
  id: number;
  question: string;
  filters: BrainFilters | undefined;
  phase: AskPhase;
  passages: BrainPassage[];
  text: string;
  error: BrainError | LocalModelError | null;
  /** When the passages came back and the model was asked (for the elapsed time while it reasons). */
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
  filters: BrainFilters | undefined;
  brainEndpoint: string;
  model: { endpoint: string; model: string; apiKey: string };
  locale: Locale;
}

/** Retrieves passages for the question, then streams the local model's cited answer into a new turn. */
export async function ask(input: AskInput): Promise<void> {
  controller?.abort();
  const abort = new AbortController();
  controller = abort;
  const answered = state.turns.filter((t) => t.phase === 'done' && t.text.trim());
  const previous = state.turns.at(-1);
  const id = nextId++;
  emit({
    turns: [
      ...state.turns,
      { id, question: input.question.trim(), filters: input.filters, phase: 'searching', passages: [], text: '', error: null, askedAt: null },
    ],
    selected: id,
  });
  try {
    const query = retrievalQuery(input.question, previous?.question);
    const passages = await brainSearch(input.brainEndpoint, { query, k: ASK_PASSAGES, filters: input.filters }, abort.signal);
    if (abort.signal.aborted) return patch(id, { phase: 'stopped' });
    if (!passages.length) return patch(id, { passages, phase: 'empty' });
    patch(id, { passages, phase: 'generating', askedAt: Date.now() });
    const history = answered.slice(-HISTORY_TURNS).map((t) => ({ question: t.question, answer: t.text }));
    await streamChat({
      ...input.model,
      messages: libraryMessages(input.question, passages, input.locale, history),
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
