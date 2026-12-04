import type { BrainFilters, BrainPassage } from '@legalpuente/schema';
import { Icon } from '@legalpuente/ui/Icon';
import { useEffect, useId, useMemo, useRef, useState, type FormEvent } from 'react';
import { format, settleRoute, type Route } from '../route';
import { useStrings } from '../store';
import { asBrainError, brainSearch, BrainError } from './brainClient';
import { useBrain } from './brainContext';
import './library.css';
import { BrainProblem, BrainStatus, Filters, isTyping, NO_FILTERS, Skeleton, toFilters, type FilterValues } from './parts';
import { PassageMeta, PassageText, SourceActions } from './Passage';
import { queryTerms } from './passages';
import { LIBRARY_STRINGS } from './strings';

/** Passages a plain search returns. */
const SEARCH_PASSAGES = 15;

interface Results {
  query: string;
  passages: BrainPassage[];
}

/** The last search, kept while the tab is open so a trip to Ask and back finds it where it was. */
let lastSearch: { query: string; filters: FilterValues; results: Results | null } = { query: '', filters: NO_FILTERS, results: null };

/**
 * The public documentary library, search first: one prominent search field with its filters as a popover and
 * removable chips, the passages as a calm ruled list on one sheet. Asking questions lives in its own view; each
 * search and each document offers the way there. Opens without the case keys: it holds public documents only.
 */
export function LibraryView({ intent }: { intent: Extract<Route, { view: 'library' }> }) {
  const s = useStrings(LIBRARY_STRINGS);
  const brain = useBrain();
  const ids = { query: useId(), queryHelp: useId() };
  const headingRef = useRef<HTMLHeadingElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState(lastSearch.query);
  const [filterValues, setFilterValues] = useState<FilterValues>(lastSearch.filters);
  const [results, setResults] = useState<Results | null>(lastSearch.results);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<BrainError | null>(null);
  const searchController = useRef<AbortController | null>(null);

  useEffect(() => {
    lastSearch = { query, filters: filterValues, results };
  }, [query, filterValues, results]);

  useEffect(() => {
    headingRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== '/' || e.metaKey || e.ctrlKey || e.altKey || isTyping(e.target)) return;
      e.preventDefault();
      inputRef.current?.focus();
      inputRef.current?.select();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      searchController.current?.abort();
    };
  }, []);

  const ready = brain.status.state === 'ready';
  const health = brain.status.state === 'ready' ? brain.status.health : null;
  const filters = toFilters(filterValues);
  const terms = useMemo(() => queryTerms(results?.query ?? ''), [results?.query]);

  const search = async (q: string, withFilters: BrainFilters | undefined) => {
    searchController.current?.abort();
    const abort = new AbortController();
    searchController.current = abort;
    setSearchError(null);
    setSearching(true);
    try {
      setResults({ query: q, passages: await brainSearch(brain.endpoint, { query: q, k: SEARCH_PASSAGES, filters: withFilters }, abort.signal) });
    } catch (error) {
      if (!abort.signal.aborted) setSearchError(asBrainError(error));
    } finally {
      if (searchController.current === abort) {
        searchController.current = null;
        setSearching(false);
      }
    }
  };

  // "Show in library" from an answer's source: run that search once the library is connected. Each arrival
  // (a new `intent` object per navigation) runs once, even if the library reconnects later; a search cut off
  // by an unmount (which aborts it) runs again on the next mount.
  const handled = useRef<object | null>(null);
  useEffect(() => {
    if (!intent.q || !ready || handled.current === intent) return;
    handled.current = intent;
    setQuery(intent.q);
    void search(intent.q, filters);
    settleRoute({ view: 'library' });
    return () => {
      if (searchController.current) handled.current = null;
    };
  }, [intent, ready]);

  const runSearch = (event: FormEvent) => {
    event.preventDefault();
    void search(query.trim(), filters);
  };

  // A filter change re-runs the search on screen, so the list always matches the chips above it.
  const changeFilters = (next: FilterValues) => {
    setFilterValues(next);
    if (ready && results) void search(results.query, toFilters(next));
  };

  const suggest = (q: string) => {
    setQuery(q);
    void search(q, filters);
  };

  const canSearch = ready && !searching && query.trim().length >= 2;

  return (
    <main className="ws-page library" aria-labelledby="library-title">
      <div className="library-inner">
        <header className="lib-head">
          <h1 id="library-title" className="lib-title" ref={headingRef} tabIndex={-1}>
            {s.title}
          </h1>
          <BrainStatus s={s} />
        </header>
        <div className="lib-lede-row">
          <p className="lib-lede">{s.lede}</p>
          <a className="btn btn-line lib-ask-link" href={format({ view: 'ask' })}>
            <Icon name="chat" small />
            {s.askInstead}
          </a>
        </div>

        <section className="library-main" aria-label={s.resultsLabel}>
          <form className="lib-search" role="search" onSubmit={runSearch} noValidate>
            <label className="sr-only" htmlFor={ids.query}>
              {s.searchLabel}
            </label>
            <div className="lib-search-row">
              <div className="lib-search-field">
                <Icon name="search" />
                <input
                  id={ids.query}
                  ref={inputRef}
                  className="lib-search-input"
                  type="search"
                  enterKeyHint="search"
                  autoComplete="off"
                  spellCheck={false}
                  placeholder={s.searchLabel}
                  aria-describedby={ids.queryHelp}
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                />
                <kbd className="lib-kbd" aria-hidden="true">
                  /
                </kbd>
              </div>
              <button type="submit" className="btn lib-go" disabled={!canSearch}>
                {s.search}
              </button>
            </div>
            <p className="lib-help" id={ids.queryHelp}>
              {s.searchHelp} <span className="sr-only">{s.shortcut}</span>
            </p>
            {health ? <Filters s={s} health={health} values={filterValues} onChange={changeFilters} /> : null}
          </form>

          <p className="lib-results-status num" role="status">
            {searching ? s.searching : results ? s.results(results.passages.length, results.query) : ''}
          </p>

          {brain.status.state === 'error' ? (
            <BrainProblem s={s} error={brain.status.error} onRetry={() => brain.connect()} />
          ) : searchError && searchError.code !== 'aborted' ? (
            <BrainProblem s={s} error={searchError} onRetry={() => brain.connect()} />
          ) : searching ? (
            <Skeleton />
          ) : results ? (
            results.passages.length ? (
              <>
                <AskBridge s={s} query={results.query} />
                <ol className="lib-sheet lib-results" aria-label={s.resultsLabel}>
                  {results.passages.map((p, i) => (
                    <li key={p.chunkId}>
                      <article className="lib-hit" aria-labelledby={`lib-hit-${i}`}>
                        <span className="num carbon lib-hit-n" aria-hidden="true">
                          {i + 1}
                        </span>
                        <div className="lib-hit-body">
                          <h2 className="lib-hit-title" id={`lib-hit-${i}`}>
                            {p.title}
                          </h2>
                          <PassageMeta passage={p} />
                          <PassageText text={p.text} terms={terms} max={440} />
                          <div className="lib-hit-actions">
                            <SourceActions passage={p} />
                            <a className="btn btn-quiet lib-action" href={format({ view: 'ask', draft: s.askAboutDraft(p.title.trim(), p.docSymbol.trim()) })}>
                              <Icon name="chat" small />
                              {s.askAbout}
                            </a>
                          </div>
                        </div>
                      </article>
                    </li>
                  ))}
                </ol>
              </>
            ) : (
              <div className="lib-sheet lib-state">
                <p className="lib-state-title">{s.noResultsTitle}</p>
                <p>{s.noResults}</p>
                {filters ? (
                  <button type="button" className="btn btn-quiet lib-state-btn" onClick={() => changeFilters(NO_FILTERS)}>
                    <Icon name="close" small />
                    {s.clear}
                  </button>
                ) : null}
              </div>
            )
          ) : ready ? (
            <div className="lib-sheet lib-state">
              <p className="lib-state-title">{s.emptyTitle}</p>
              <p>{s.start}</p>
              <p className="lib-try-label">{s.tryThese}</p>
              <ul className="lib-try">
                {s.suggestions.map((q) => (
                  <li key={q}>
                    <button type="button" className="lib-try-btn" onClick={() => suggest(q)}>
                      <Icon name="search" small />
                      {q}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <div className="lib-sheet lib-state" aria-busy="true">
              <p>{s.checking(brain.endpoint)}</p>
            </div>
          )}
        </section>
      </div>
    </main>
  );
}

/** Above the passages: the same words as a question, answered with citations in the Ask view. */
function AskBridge({ s, query }: { s: (typeof LIBRARY_STRINGS)['es']; query: string }) {
  return (
    <div className="lib-bridge">
      <Icon name="chat" />
      <p>{s.bridge(query)}</p>
      <a className="btn lib-bridge-go" href={format({ view: 'ask', ask: query })}>
        {s.bridgeGo}
        <Icon name="arrow" small />
      </a>
    </div>
  );
}
