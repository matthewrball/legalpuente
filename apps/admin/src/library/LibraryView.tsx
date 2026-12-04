import type { BrainFilters, BrainHealth, BrainPassage } from '@legalpuente/schema';
import { Icon } from '@legalpuente/ui/Icon';
import { useEffect, useId, useMemo, useRef, useState, type FormEvent, type ReactNode, type RefObject } from 'react';
import { LocalModelError, streamChat, toParagraphs } from '../draft/localModel';
import { asLocalModelError, LocalModelErrorNote, LocalModelFields, useLocalModelSettings } from '../draft/LocalModelSettings';
import { useCopy } from '../draft/useCopy';
import { useAdmin, useStrings } from '../store';
import { ASK_PASSAGES, libraryMessages } from './ask';
import { asBrainError, brainSearch, BrainError } from './brainClient';
import { useBrain } from './brainContext';
import './library.css';
import { PassageMeta, PassageText, revealPassage, SourceActions } from './Passage';
import { citedParts, formatCitation, queryTerms } from './passages';

/** Passages a plain search returns. */
const SEARCH_PASSAGES = 15;

const S = {
  es: {
    title: 'Biblioteca',
    lede: 'Informes, resoluciones y medidas cautelares públicas sobre Nicaragua (Naciones Unidas, CIDH, organizaciones de derechos humanos), con la página de cada pasaje. La búsqueda corre en esta computadora: ninguna consulta sale de ella.',
    checking: (endpoint: string) => `Conectando con la biblioteca en ${endpoint}…`,
    checkingShort: 'Conectando…',
    connected: 'Biblioteca conectada',
    offline: 'Sin conexión',
    documents: (n: string) => `${n} documentos`,
    chunks: (n: string) => `${n} pasajes`,
    builtAt: (d: string) => `índice del ${d}`,
    model: 'Modelo de búsqueda',
    server: 'Dirección de la biblioteca',
    serverHelp: 'Solo se acepta un servicio en esta computadora (localhost, 127.0.0.1 o [::1]). No se guarda.',
    connect: 'Conectar',
    retry: 'Reintentar',
    brainErrors: {
      unreachable: (endpoint: string) => `No se pudo conectar con la biblioteca en ${endpoint}.`,
      no_index: 'La biblioteca está en marcha, pero todavía no tiene índice.',
      invalid_response:
        'En esa dirección respondió algo que no es la biblioteca. Revise el puerto: la biblioteca usa el 8100 y el modelo local, el 8000.',
      invalid_url: 'La dirección no es válida. Ejemplo: http://127.0.0.1:8100',
      not_local:
        'Solo se permite una biblioteca en esta computadora (localhost, 127.0.0.1 o [::1]). Las consultas no pueden enviarse a otra dirección.',
      invalid_request: 'Escriba entre 2 y 2.000 caracteres.',
      http: (status: number) => `La biblioteca respondió con el error ${status}.`,
      aborted: 'Búsqueda cancelada.',
    },
    startLead: 'La biblioteca corre en esta computadora. Desde la carpeta del repositorio de LegalPuente, iníciela con:',
    indexLead: 'La primera vez, descargue los documentos y construya el índice antes de iniciarla:',
    rebuildLead: 'Descargue los documentos, construya el índice y vuelva a iniciar la biblioteca:',
    networkNote: 'Si el navegador pregunta si esta página puede acceder a su red local, acepte.',
    searchLabel: 'Buscar en la biblioteca',
    searchHelp: 'Un tema, un lugar, una institución o el símbolo de un documento. Encuentra pasajes en español y en inglés.',
    shortcut: 'Pulse / para buscar desde cualquier parte de esta vista.',
    search: 'Buscar',
    filters: 'Filtros',
    filtersLabel: (n: number) => (n ? `Filtros: ${n} activos` : 'Filtros'),
    section: 'Sección',
    organization: 'Organización',
    language: 'Idioma',
    yearFrom: 'Desde',
    yearTo: 'Hasta',
    all: 'Todas',
    any: 'Cualquiera',
    languages: { ES: 'Español', EN: 'Inglés' },
    clear: 'Quitar filtros',
    done: 'Listo',
    remove: (label: string) => `Quitar el filtro ${label}`,
    yearRange: (from: string, to: string) => (from && to ? `${from}–${to}` : from ? `Desde ${from}` : `Hasta ${to}`),
    searching: 'Buscando en la biblioteca…',
    results: (n: number, q: string) => (n === 1 ? `1 pasaje para «${q}»` : `${n} pasajes para «${q}»`),
    askResults: (n: number) => (n === 1 ? 'Fuente de la respuesta: 1 pasaje' : `Fuentes de la respuesta: ${n} pasajes`),
    noResultsTitle: 'Ningún pasaje coincide.',
    noResults: 'Pruebe con otras palabras o quite filtros.',
    resultsLabel: 'Pasajes encontrados',
    emptyTitle: 'Busque un tema, un lugar o un documento',
    start: 'Los resultados aparecen aquí, cada uno con su documento, su página y un enlace a la fuente original.',
    tryThese: 'Por ejemplo',
    suggestions: ['presos políticos', 'despojo de la nacionalidad', 'libertad religiosa', 'medidas cautelares', 'El Chipote'],
    ask: {
      title: 'Preguntar a la biblioteca',
      explain:
        'Un modelo de lenguaje que corre en esta computadora responde solo con los pasajes que encuentre la biblioteca y cita cada afirmación con el número del pasaje. Respeta los filtros de la búsqueda.',
      question: 'Pregunta',
      questionHelp: 'Ctrl o ⌘ + Intro para preguntar.',
      go: 'Preguntar',
      again: 'Preguntar de nuevo',
      stop: 'Detener',
      searching: 'Buscando pasajes…',
      generating: 'El modelo local está redactando la respuesta…',
      done: 'Respuesta lista.',
      stopped: 'Respuesta detenida. El texto parcial se conserva.',
      noPassages:
        'La biblioteca no encontró pasajes para esa pregunta, así que no se consultó al modelo. Pruebe con otras palabras o quite filtros.',
      needsLibrary: 'Conecte la biblioteca para preguntar.',
      answerTitle: 'Respuesta',
      notice: 'Generada por un modelo local a partir de los pasajes numerados. Verifique cada cita en la fuente antes de usarla.',
      copy: 'Copiar respuesta',
      copied: 'Copiada',
      sources: 'Fuentes',
      goTo: (n: number) => `Ir al pasaje ${n}`,
      missingRef: (n: number) => `No hay pasaje ${n}: el modelo citó una fuente que no recibió.`,
      model: 'Modelo local',
    },
  },
  en: {
    title: 'Library',
    lede: 'Public reports, resolutions and precautionary measures on Nicaragua (United Nations, IACHR, human-rights organizations), with the page of every passage. Search runs on this computer: no query leaves it.',
    checking: (endpoint: string) => `Connecting to the library at ${endpoint}…`,
    checkingShort: 'Connecting…',
    connected: 'Library connected',
    offline: 'Not connected',
    documents: (n: string) => `${n} documents`,
    chunks: (n: string) => `${n} passages`,
    builtAt: (d: string) => `indexed ${d}`,
    model: 'Search model',
    server: 'Library address',
    serverHelp: 'Only a service on this computer is accepted (localhost, 127.0.0.1 or [::1]). It is not saved.',
    connect: 'Connect',
    retry: 'Try again',
    brainErrors: {
      unreachable: (endpoint: string) => `Could not connect to the library at ${endpoint}.`,
      no_index: 'The library is running but has no index yet.',
      invalid_response:
        'Something other than the library answered at that address. Check the port: the library uses 8100 and the local model 8000.',
      invalid_url: 'That address is not valid. Example: http://127.0.0.1:8100',
      not_local:
        'Only a library on this computer is allowed (localhost, 127.0.0.1 or [::1]). Queries cannot be sent to any other address.',
      invalid_request: 'Type between 2 and 2,000 characters.',
      http: (status: number) => `The library answered with error ${status}.`,
      aborted: 'Search cancelled.',
    },
    startLead: 'The library runs on this computer. From the LegalPuente repository folder, start it with:',
    indexLead: 'The first time, download the documents and build the index before starting it:',
    rebuildLead: 'Download the documents, build the index and start the library again:',
    networkNote: 'If the browser asks whether this page may access your local network, allow it.',
    searchLabel: 'Search the library',
    searchHelp: 'A topic, a place, an institution or a document symbol. Finds passages in Spanish and English.',
    shortcut: 'Press / to search from anywhere in this view.',
    search: 'Search',
    filters: 'Filters',
    filtersLabel: (n: number) => (n ? `Filters: ${n} active` : 'Filters'),
    section: 'Section',
    organization: 'Organization',
    language: 'Language',
    yearFrom: 'From',
    yearTo: 'To',
    all: 'All',
    any: 'Any',
    languages: { ES: 'Spanish', EN: 'English' },
    clear: 'Clear filters',
    done: 'Done',
    remove: (label: string) => `Remove the filter ${label}`,
    yearRange: (from: string, to: string) => (from && to ? `${from}–${to}` : from ? `From ${from}` : `Until ${to}`),
    searching: 'Searching the library…',
    results: (n: number, q: string) => (n === 1 ? `1 passage for “${q}”` : `${n} passages for “${q}”`),
    askResults: (n: number) => (n === 1 ? 'Source of the answer: 1 passage' : `Sources of the answer: ${n} passages`),
    noResultsTitle: 'No passage matches.',
    noResults: 'Try other words or clear the filters.',
    resultsLabel: 'Passages found',
    emptyTitle: 'Search for a topic, a place or a document',
    start: 'Results appear here, each with its document, its page and a link to the original source.',
    tryThese: 'For example',
    suggestions: ['political prisoners', 'stripping of nationality', 'freedom of religion', 'precautionary measures', 'El Chipote'],
    ask: {
      title: 'Ask the library',
      explain:
        'A language model running on this computer answers only from the passages the library finds, and cites every statement with the passage number. It follows the search filters.',
      question: 'Question',
      questionHelp: 'Ctrl or ⌘ + Enter to ask.',
      go: 'Ask',
      again: 'Ask again',
      stop: 'Stop',
      searching: 'Finding passages…',
      generating: 'The local model is writing the answer…',
      done: 'Answer ready.',
      stopped: 'Answer stopped. The partial text is kept.',
      noPassages:
        'The library found no passages for that question, so the model was not asked. Try other words or clear the filters.',
      needsLibrary: 'Connect the library to ask.',
      answerTitle: 'Answer',
      notice: 'Generated by a local model from the numbered passages. Check every citation against the source before using it.',
      copy: 'Copy answer',
      copied: 'Copied',
      sources: 'Sources',
      goTo: (n: number) => `Go to passage ${n}`,
      missingRef: (n: number) => `There is no passage ${n}: the model cited a source it did not receive.`,
      model: 'Local model',
    },
  },
};

type Strings = (typeof S)['es'];

interface Results {
  /** Increments with every new list, so an answer knows whether the passages on screen are still its sources. */
  id: number;
  kind: 'search' | 'ask';
  query: string;
  passages: BrainPassage[];
}

interface FilterValues {
  section: string;
  organization: string;
  language: '' | 'ES' | 'EN';
  yearFrom: string;
  yearTo: string;
}

const NO_FILTERS: FilterValues = { section: '', organization: '', language: '', yearFrom: '', yearTo: '' };

function toFilters(f: FilterValues): BrainFilters | undefined {
  const filters: BrainFilters = {};
  if (f.section) filters.sections = [f.section];
  if (f.organization) filters.organizations = [f.organization];
  if (f.language) filters.languages = [f.language];
  if (f.yearFrom) filters.yearFrom = Number(f.yearFrom);
  if (f.yearTo) filters.yearTo = Number(f.yearTo);
  return Object.keys(filters).length ? filters : undefined;
}

const passageId = (n: number) => `lib-passage-${n}`;

/** Inputs where "/" is typing, not the search shortcut. */
const isTyping = (el: EventTarget | null) =>
  el instanceof HTMLElement && (el.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName));

/**
 * The public documentary library, search first: one prominent search field with its filters as a popover and
 * removable chips, the passages as a calm ruled list on one sheet, and "ask the library" in a column that stays
 * beside them. Opens without the case keys: it holds public documents only.
 */
export function LibraryView() {
  const s = useStrings(S);
  const brain = useBrain();
  const ids = { query: useId(), queryHelp: useId() };
  const headingRef = useRef<HTMLHeadingElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState('');
  const [filterValues, setFilterValues] = useState<FilterValues>(NO_FILTERS);
  const [results, setResults] = useState<Results | null>(null);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<BrainError | null>(null);
  const seq = useRef(0);
  const searchController = useRef<AbortController | null>(null);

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

  const showResults = (kind: Results['kind'], q: string, passages: BrainPassage[]): number => {
    const id = ++seq.current;
    setResults({ id, kind, query: q, passages });
    return id;
  };

  const search = async (q: string, withFilters: BrainFilters | undefined) => {
    searchController.current?.abort();
    const abort = new AbortController();
    searchController.current = abort;
    setSearchError(null);
    setSearching(true);
    try {
      showResults('search', q, await brainSearch(brain.endpoint, { query: q, k: SEARCH_PASSAGES, filters: withFilters }, abort.signal));
    } catch (error) {
      if (!abort.signal.aborted) setSearchError(asBrainError(error));
    } finally {
      if (searchController.current === abort) {
        searchController.current = null;
        setSearching(false);
      }
    }
  };

  const runSearch = (event: FormEvent) => {
    event.preventDefault();
    void search(query.trim(), filters);
  };

  // A filter change re-runs the search on screen, so the list always matches the chips above it.
  const changeFilters = (next: FilterValues) => {
    setFilterValues(next);
    if (ready && results?.kind === 'search') void search(results.query, toFilters(next));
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
        <p className="lib-lede">{s.lede}</p>

        <div className="library-layout">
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
              {searching
                ? s.searching
                : results
                  ? results.kind === 'ask'
                    ? s.askResults(results.passages.length)
                    : s.results(results.passages.length, results.query)
                  : ''}
            </p>

            {brain.status.state === 'error' ? (
              <BrainProblem s={s} error={brain.status.error} onRetry={() => brain.connect()} />
            ) : searchError && searchError.code !== 'aborted' ? (
              <BrainProblem s={s} error={searchError} onRetry={() => brain.connect()} />
            ) : searching ? (
              <Skeleton />
            ) : results ? (
              results.passages.length ? (
                <ol className="lib-sheet lib-results" aria-label={s.resultsLabel}>
                  {results.passages.map((p, i) => (
                    <li key={`${results.id}-${p.chunkId}`}>
                      <article
                        id={passageId(i + 1)}
                        className="lib-hit"
                        tabIndex={-1}
                        aria-labelledby={`${passageId(i + 1)}-title`}
                      >
                        <span className="num carbon lib-hit-n" aria-hidden="true">
                          {i + 1}
                        </span>
                        <div className="lib-hit-body">
                          <h2 className="lib-hit-title" id={`${passageId(i + 1)}-title`}>
                            {p.title}
                          </h2>
                          <PassageMeta passage={p} />
                          <PassageText text={p.text} terms={terms} max={440} />
                          <SourceActions passage={p} />
                        </div>
                      </article>
                    </li>
                  ))}
                </ol>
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

          <aside className="library-side">
            <AskPanel s={s} filters={filters} ready={ready} results={results} onResults={showResults} />
          </aside>
        </div>
      </div>
    </main>
  );
}

function Skeleton() {
  return (
    <div className="lib-sheet lib-skeleton" aria-hidden="true">
      {[0, 1, 2].map((i) => (
        <div key={i} className="lib-skeleton-row">
          <span />
          <span />
          <span />
          <span />
        </div>
      ))}
    </div>
  );
}

/** Open/closed state of a small popover: closes on Escape (focus back to its button) and on a click outside. */
function usePopover(): {
  open: boolean;
  setOpen(open: boolean): void;
  wrapRef: RefObject<HTMLDivElement | null>;
  triggerRef: RefObject<HTMLButtonElement | null>;
} {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!wrapRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      setOpen(false);
      triggerRef.current?.focus();
    };
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);
  return { open, setOpen, wrapRef, triggerRef };
}

function Popover({
  label,
  trigger,
  className,
  children,
}: {
  label: string;
  trigger: ReactNode;
  className: string;
  children: (close: () => void) => ReactNode;
}) {
  const { open, setOpen, wrapRef, triggerRef } = usePopover();
  const id = useId();
  const close = () => {
    setOpen(false);
    triggerRef.current?.focus();
  };
  return (
    <div className="lib-pop-wrap" ref={wrapRef}>
      <button
        type="button"
        ref={triggerRef}
        className={className}
        aria-expanded={open}
        aria-controls={id}
        aria-label={label}
        onClick={() => setOpen(!open)}
      >
        {trigger}
      </button>
      {open ? (
        <div className="lib-pop" id={id} role="dialog" aria-label={label}>
          {children(close)}
        </div>
      ) : null}
    </div>
  );
}

/** Connection state and the library's address, compact in the header; the address opens in a popover. */
function BrainStatus({ s }: { s: Strings }) {
  const { locale } = useAdmin();
  const brain = useBrain();
  const id = useId();
  const [draft, setDraft] = useState(brain.endpoint);
  const fmt = new Intl.NumberFormat(locale);
  const { status } = brain;

  let builtAt = '';
  if (status.state === 'ready') {
    const date = new Date(status.health.builtAt);
    builtAt = Number.isNaN(date.getTime()) ? status.health.builtAt : new Intl.DateTimeFormat(locale, { dateStyle: 'medium' }).format(date);
  }
  let host = brain.endpoint;
  try {
    host = new URL(brain.endpoint).host;
  } catch {
    // Shown as typed.
  }
  const state = status.state === 'ready' ? 'ready' : status.state === 'error' ? 'error' : 'checking';

  return (
    <div className="lib-conn">
      <p className="lib-conn-status num" data-state={state} role="status">
        <span className="lib-conn-dot" aria-hidden="true" />
        {status.state === 'ready' ? (
          <>
            <span className="lib-conn-main">{s.connected}</span>
            <span>{s.documents(fmt.format(status.health.documents))}</span>
            <span>{s.chunks(fmt.format(status.health.chunks))}</span>
            {builtAt ? <span>{s.builtAt(builtAt)}</span> : null}
          </>
        ) : status.state === 'error' ? (
          <span className="lib-conn-main">{s.offline}</span>
        ) : (
          <span className="lib-conn-main">{s.checkingShort}</span>
        )}
      </p>
      <Popover
        label={`${s.server}: ${brain.endpoint}`}
        className="lib-conn-addr"
        trigger={
          <>
            <span className="num">{host}</span>
            <Icon name="chevron" small />
          </>
        }
      >
        {(close) => (
          <form
            className="lib-server-form"
            onSubmit={(e) => {
              e.preventDefault();
              brain.connect(draft);
              close();
            }}
            noValidate
          >
            <label className="lib-pop-label" htmlFor={id}>
              {s.server}
            </label>
            <div className="lib-server-row">
              <input
                id={id}
                className="field num"
                type="url"
                inputMode="url"
                spellCheck={false}
                autoComplete="off"
                value={draft}
                aria-describedby={`${id}-help`}
                onChange={(e) => setDraft(e.target.value)}
              />
              <button type="submit" className="btn lib-go" disabled={status.state === 'checking'}>
                {s.connect}
              </button>
            </div>
            <p className="lib-pop-help" id={`${id}-help`}>
              {s.serverHelp}
            </p>
            {status.state === 'ready' ? (
              <p className="lib-pop-help num">
                {s.model}: <span className="lib-pop-model">{status.health.model}</span>
              </p>
            ) : null}
          </form>
        )}
      </Popover>
    </div>
  );
}

/** What is wrong with the library connection and the commands that fix it. */
function BrainProblem({
  s,
  error,
  onRetry,
  compact = false,
}: {
  s: Strings;
  error: BrainError;
  onRetry(): void;
  compact?: boolean;
}) {
  const { endpoint } = useBrain();
  const e = s.brainErrors;
  const title =
    error.code === 'unreachable' ? e.unreachable(endpoint) : error.code === 'http' ? e.http(error.status ?? 0) : e[error.code];
  const commands =
    error.code === 'unreachable'
      ? [
          { lead: s.startLead, lines: ['pnpm brain'] },
          { lead: s.indexLead, lines: ['pnpm --filter @legalpuente/brain run fetch', 'pnpm --filter @legalpuente/brain run index'] },
        ]
      : error.code === 'no_index'
        ? [{ lead: s.rebuildLead, lines: ['pnpm --filter @legalpuente/brain run fetch', 'pnpm --filter @legalpuente/brain run index', 'pnpm brain'] }]
        : [];
  const retryable = error.code !== 'invalid_request' && error.code !== 'invalid_url' && error.code !== 'not_local';
  return (
    <div className={compact ? 'lib-problem lib-problem-compact' : 'lib-sheet lib-problem'} role="alert">
      <p className="lib-problem-title">
        <Icon name="alert" small />
        {title}
      </p>
      {error.code === 'http' && error.detail ? <p className="lib-problem-detail num">{error.detail}</p> : null}
      {commands.map((c) => (
        <div key={c.lead} className="lib-problem-step">
          <p>{c.lead}</p>
          {c.lines.map((line) => (
            <code key={line}>{line}</code>
          ))}
        </div>
      ))}
      {error.code === 'unreachable' ? <p className="lib-problem-note">{s.networkNote}</p> : null}
      {retryable ? (
        <button type="button" className="btn btn-line lib-problem-retry" onClick={onRetry}>
          <Icon name="refresh" small />
          {s.retry}
        </button>
      ) : null}
    </div>
  );
}

/** "Filtros" with the number of active filters, opening the five filters in a popover; the active ones as chips. */
function Filters({
  s,
  health,
  values,
  onChange,
}: {
  s: Strings;
  health: BrainHealth;
  values: FilterValues;
  onChange(values: FilterValues): void;
}) {
  const base = useId();
  const years = useMemo(() => [...new Set(health.years)].sort((a, b) => a - b), [health.years]);
  const set = (patch: Partial<FilterValues>) => onChange({ ...values, ...patch });
  const chips: { key: string; label: string; clear: Partial<FilterValues> }[] = [];
  if (values.section) chips.push({ key: 'section', label: values.section, clear: { section: '' } });
  if (values.organization) chips.push({ key: 'organization', label: values.organization, clear: { organization: '' } });
  if (values.language) chips.push({ key: 'language', label: s.languages[values.language], clear: { language: '' } });
  if (values.yearFrom || values.yearTo) {
    chips.push({ key: 'years', label: s.yearRange(values.yearFrom, values.yearTo), clear: { yearFrom: '', yearTo: '' } });
  }
  const count = chips.length;

  const select = (key: keyof FilterValues, label: string, options: { value: string; label: string }[], none: string) => (
    <div className={`lib-filter lib-filter-${key}`}>
      <label className="lib-pop-label" htmlFor={`${base}-${key}`}>
        {label}
      </label>
      <select
        id={`${base}-${key}`}
        className="field lib-select"
        value={values[key]}
        onChange={(e) => set({ [key]: e.target.value } as Partial<FilterValues>)}
      >
        <option value="">{none}</option>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </div>
  );
  const asOptions = (list: readonly (string | number)[]) => list.map((v) => ({ value: String(v), label: String(v) }));

  return (
    <div className="lib-filters">
      <Popover
        label={s.filtersLabel(count)}
        className="lib-filters-btn"
        trigger={
          <>
            <Icon name="layers" small />
            {s.filters}
            {count ? <span className="num lib-filters-count">{count}</span> : null}
          </>
        }
      >
        {(close) => (
          <div className="lib-filters-pop">
            <div className="lib-filters-grid">
              {health.sections.length ? select('section', s.section, asOptions(health.sections), s.all) : null}
              {health.organizations.length ? select('organization', s.organization, asOptions(health.organizations), s.all) : null}
              {select(
                'language',
                s.language,
                (['ES', 'EN'] as const).map((l) => ({ value: l, label: s.languages[l] })),
                s.any,
              )}
              {years.length ? select('yearFrom', s.yearFrom, asOptions(years), s.any) : null}
              {years.length ? select('yearTo', s.yearTo, asOptions(years), s.any) : null}
            </div>
            <div className="lib-filters-foot">
              <button type="button" className="lib-link" disabled={!count} onClick={() => onChange(NO_FILTERS)}>
                {s.clear}
              </button>
              <button type="button" className="btn btn-quiet lib-filters-done" onClick={close}>
                {s.done}
              </button>
            </div>
          </div>
        )}
      </Popover>
      {chips.length ? (
        <ul className="lib-chips">
          {chips.map((c) => (
            <li key={c.key}>
              <button type="button" className="lib-chip" aria-label={s.remove(c.label)} onClick={() => set(c.clear)}>
                <span className="num">{c.label}</span>
                <Icon name="close" small />
              </button>
            </li>
          ))}
          {chips.length > 1 ? (
            <li>
              <button type="button" className="lib-link" onClick={() => onChange(NO_FILTERS)}>
                {s.clear}
              </button>
            </li>
          ) : null}
        </ul>
      ) : null}
    </div>
  );
}

type AskPhase = 'idle' | 'searching' | 'generating' | 'done' | 'stopped' | 'empty' | 'error';

function AskPanel({
  s,
  filters,
  ready,
  results,
  onResults,
}: {
  s: Strings;
  filters: BrainFilters | undefined;
  ready: boolean;
  results: Results | null;
  onResults(kind: Results['kind'], query: string, passages: BrainPassage[]): number;
}) {
  const a = s.ask;
  const { locale } = useAdmin();
  const brain = useBrain();
  const settings = useLocalModelSettings();
  const ids = { question: useId(), title: useId(), help: useId() };
  const [question, setQuestion] = useState('');
  const [phase, setPhase] = useState<AskPhase>('idle');
  const [text, setText] = useState('');
  const [error, setError] = useState<BrainError | LocalModelError | null>(null);
  const [answerId, setAnswerId] = useState<number | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const controller = useRef<AbortController | null>(null);
  const [copyState, copy] = useCopy();

  useEffect(() => () => controller.current?.abort(), []);

  // A new search replaced the passages this answer cites: stop it rather than point at the wrong ones.
  const active = answerId !== null && results?.id === answerId;
  useEffect(() => {
    if (answerId !== null && results?.id !== answerId) controller.current?.abort();
  }, [answerId, results?.id]);

  const busy = phase === 'searching' || phase === 'generating';

  const fail = (e: LocalModelError) => {
    setError(e);
    setPhase('error');
    if (e.code !== 'empty' && e.code !== 'aborted') setSettingsOpen(true);
  };

  const ask = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    const q = question.trim();
    controller.current?.abort();
    const abort = new AbortController();
    controller.current = abort;
    setError(null);
    setText('');
    setAnswerId(null);
    setPhase('searching');
    try {
      const passages = await brainSearch(brain.endpoint, { query: q, k: ASK_PASSAGES, filters }, abort.signal);
      if (abort.signal.aborted) {
        setPhase('stopped');
        return;
      }
      setAnswerId(onResults('ask', q, passages));
      if (!passages.length) {
        setPhase('empty');
        return;
      }
      setPhase('generating');
      await streamChat({
        endpoint: settings.endpoint,
        model: settings.model,
        apiKey: settings.apiKey,
        messages: libraryMessages(q, passages, locale),
        signal: abort.signal,
        onText: setText,
      });
      setPhase('done');
    } catch (e) {
      if (e instanceof BrainError) {
        if (e.code === 'aborted') setPhase('stopped');
        else {
          setError(e);
          setPhase('error');
        }
      } else if (e instanceof LocalModelError && e.code === 'aborted') {
        setPhase('stopped');
      } else {
        fail(asLocalModelError(e));
      }
    } finally {
      if (controller.current === abort) controller.current = null;
    }
  };

  const passages = active ? results.passages : [];
  const paragraphs = active ? toParagraphs(text) : [];
  const status =
    phase === 'searching'
      ? a.searching
      : !active
        ? ''
        : phase === 'generating'
          ? a.generating
          : phase === 'done'
            ? a.done
            : phase === 'stopped'
              ? a.stopped
              : '';
  let host = settings.endpoint;
  try {
    host = new URL(settings.endpoint).host;
  } catch {
    // Shown as typed; the fields explain what is wrong with it.
  }

  const copyAnswer = () => {
    const sources = passages.map((p, i) => `[${i + 1}] ${formatCitation(p, 'text')}`).join('\n');
    copy(`${a.notice}\n\n${paragraphs.join('\n\n')}\n\n${a.sources}\n${sources}`);
  };

  return (
    <section className="coupon lib-ask" aria-labelledby={ids.title}>
      <div className="assist-body">
        <h2 id={ids.title} className="assist-title">
          <Icon name="shield" small />
          {a.title}
        </h2>
        {paragraphs.length ? null : <p className="assist-explain">{a.explain}</p>}

        <form className="assist-form" onSubmit={ask} noValidate>
          <label className="assist-label" htmlFor={ids.question}>
            {a.question}
          </label>
          <textarea
            id={ids.question}
            className="field lib-question"
            rows={3}
            value={question}
            disabled={busy}
            aria-describedby={ids.help}
            onChange={(e) => setQuestion(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) e.currentTarget.form?.requestSubmit();
            }}
          />
          <p className="assist-help" id={ids.help}>
            {a.questionHelp}
          </p>
          <details className="assist-settings lib-ask-settings" open={settingsOpen} onToggle={(e) => setSettingsOpen(e.currentTarget.open)}>
            <summary>
              <span>{a.model}</span>
              <span className="num assist-settings-host">{host}</span>
              <Icon name="chevron" small />
            </summary>
            <LocalModelFields
              settings={settings}
              disabled={busy}
              onError={fail}
              onFound={() => {
                if (phase === 'error') {
                  setError(null);
                  setPhase('idle');
                }
              }}
            />
          </details>
          {busy ? (
            <button type="button" className="btn btn-line assist-go" onClick={() => controller.current?.abort()}>
              <Icon name="stop" small />
              {a.stop}
            </button>
          ) : (
            <button type="submit" className="btn assist-go assist-go-primary" disabled={!ready || question.trim().length < 2}>
              <Icon name={paragraphs.length ? 'refresh' : 'send'} small />
              {paragraphs.length ? a.again : a.go}
            </button>
          )}
          {!ready ? <p className="assist-help">{a.needsLibrary}</p> : null}
        </form>

        <p className="assist-status" role="status">
          {status}
        </p>
        {phase === 'empty' && active ? <p className="lib-ask-empty">{a.noPassages}</p> : null}
        {phase === 'error' && error instanceof LocalModelError ? <LocalModelErrorNote error={error} endpoint={settings.endpoint} /> : null}
        {phase === 'error' && error instanceof BrainError ? (
          <BrainProblem s={s} error={error} onRetry={() => brain.connect()} compact />
        ) : null}
      </div>

      {paragraphs.length ? (
        <div className="assist-output" aria-busy={phase === 'generating'}>
          <div className="perf" aria-hidden="true" />
          <div className="assist-output-head">
            <h3 className="assist-title">{a.answerTitle}</h3>
            <button type="button" className="btn btn-quiet" disabled={phase === 'generating'} onClick={copyAnswer}>
              <Icon name={copyState === 'copied' ? 'check' : 'copy'} small />
              {copyState === 'copied' ? a.copied : a.copy}
            </button>
          </div>
          <p className="assist-notice">
            <Icon name="alert" small />
            {a.notice}
          </p>
          <div className="assist-text">
            {paragraphs.map((p, i) => (
              <p key={i}>
                <Cited text={p} count={passages.length} goTo={a.goTo} missing={a.missingRef} />
              </p>
            ))}
          </div>
        </div>
      ) : null}
    </section>
  );
}

/** Model text with its [n] markers turned into buttons that bring the cited passage into view. */
function Cited({
  text,
  count,
  goTo,
  missing,
}: {
  text: string;
  count: number;
  goTo(n: number): string;
  missing(n: number): string;
}) {
  return (
    <>
      {citedParts(text, '').map((part, i) =>
        part.kind === 'text' ? (
          <span key={i}>{part.text}</span>
        ) : part.n >= 1 && part.n <= count ? (
          <button key={i} type="button" className="lib-ref num" aria-label={goTo(part.n)} onClick={() => revealPassage(passageId(part.n))}>
            [{part.n}]
          </button>
        ) : (
          <span key={i} className="lib-ref lib-ref-missing num" title={missing(part.n)}>
            [{part.n}]
            <span className="sr-only"> ({missing(part.n)})</span>
          </span>
        ),
      )}
    </>
  );
}
