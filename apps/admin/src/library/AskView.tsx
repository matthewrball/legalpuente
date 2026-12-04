import type { BrainHealth } from '@legalpuente/schema';
import { Icon } from '@legalpuente/ui/Icon';
import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent, type ReactNode, type RefObject } from 'react';
import { LocalModelError, toParagraphs } from '../draft/localModel';
import { LocalModelErrorNote, LocalModelFields, useLocalModelSettings, type LocalModelSettings } from '../draft/LocalModelSettings';
import { useCopy } from '../draft/useCopy';
import { format, settleRoute, type Route } from '../route';
import { useAdmin, useStrings } from '../store';
import './ask.css';
import { ask, clearAskThread, isBusy, selectTurn, stopAsking, useAskThread, type AskTurn } from './askThread';
import { BrainError } from './brainClient';
import { useBrain } from './brainContext';
import { brainEmbedder, CASE_CODE, embedCases, type AskSource, type CasePassage } from './caseSources';
import './library.css';
import { BrainProblem, BrainStatus, FilterFields, filterChips, NO_FILTERS, Popover, toFilters, type FilterValues } from './parts';
import { PassageMeta, PassageText, revealPassage, SourceActions } from './Passage';
import { citedParts, formatCitation, queryTerms } from './passages';
import { LIBRARY_STRINGS } from './strings';

const S = {
  es: {
    title: 'Preguntar',
    lede: 'Respuestas a partir de los casos abiertos y de la biblioteca pública, con una cita numerada en cada afirmación. El modelo corre en esta computadora: ni las preguntas ni los casos salen de ella.',
    question: 'Pregunta',
    placeholder: 'Pregunte sobre los casos, informes, resoluciones o medidas cautelares…',
    placeholderFollowUp: 'Haga otra pregunta o pida más detalle…',
    send: 'Preguntar',
    stop: 'Detener',
    keys: 'Intro para preguntar · Mayús + Intro, línea nueva',
    scopeLabel: 'Dónde buscar',
    scopeCases: (n: number) => (n === 1 ? 'Casos abiertos (1)' : `Casos abiertos (${n})`),
    scopeLibrary: 'Biblioteca pública',
    scopeBoth: 'Casos y biblioteca',
    scopeCasesOnly: 'Solo casos',
    scopeLibraryOnly: 'Solo biblioteca',
    scopeNone: 'Elija dónde buscar',
    libraryFilters: 'Filtros de la biblioteca',
    done: 'Listo',
    startWith: 'Puede empezar por',
    suggestions: [
      'Resuma los casos urgentes: qué pasó y qué piden las personas.',
      '¿Qué casos abiertos describen detenciones sin orden judicial, y dónde ocurrieron?',
      '¿Qué estándares de la CIDH sobre detención arbitraria aplican a los casos de detención abiertos?',
      '¿Qué medidas cautelares otorgó la CIDH a personas presas por razones políticas?',
    ],
    orSearch: '¿Prefiere leer pasajes? Busque en la biblioteca',
    newChat: 'Nueva conversación',
    searchLibrary: 'Buscar en la biblioteca',
    you: 'Su pregunta',
    finding: 'Buscando en los casos y en la biblioteca…',
    reading: (n: number, secs: number) => (n ? `Leyendo ${n} fuentes y redactando · ${secs} s` : `Leyendo el resumen de los casos y redactando · ${secs} s`),
    stopped: 'Respuesta detenida. El texto parcial se conserva.',
    empty: 'No se encontraron fuentes para esta pregunta, así que no se consultó al modelo. Pruebe con otras palabras o amplíe dónde buscar.',
    libraryDown: 'La biblioteca no respondió: esta respuesta usa solo los casos abiertos.',
    brainDown: 'El servicio de búsqueda local no respondió: esta respuesta usa solo los casos abiertos, buscados por palabras.',
    wordsOnly: 'Los casos se buscaron solo por palabras, no por significado: el servicio de búsqueda local no respondió.',
    answerReady: 'Respuesta lista.',
    sources: 'Fuentes',
    showSources: (n: number) => (n === 1 ? '1 fuente' : `${n} fuentes`),
    sourcesFor: (q: string) => `Para «${q}»`,
    noSourcesYet: 'Las fuentes de cada respuesta aparecen aquí, numeradas como en el texto.',
    noSources: 'Esta respuesta solo usó el resumen de los casos abiertos.',
    notCited: 'No citada en la respuesta',
    caseTitle: (code: string) => `Caso ${code}`,
    caseLabel: 'Testimonio de un caso abierto',
    openCase: 'Abrir el caso',
    openCaseLabel: (code: string) => `Abrir el caso ${code}`,
    showInLibrary: 'Ver en la biblioteca',
    closeSources: 'Cerrar las fuentes',
    copy: 'Copiar con fuentes',
    copied: 'Copiada',
    notice: 'Generada por un modelo local a partir de las fuentes numeradas. Los casos son testimonios, no hechos comprobados. Verifique cada cita antes de usarla.',
    fine: 'Responde solo con los casos abiertos y la biblioteca. Verifique cada cita antes de usarla.',
    citation: (n: number, title: string) => `Fuente ${n}: ${title}`,
    missingRef: (n: number) => `No hay fuente ${n}: el modelo citó algo que no recibió.`,
    model: 'Modelo local',
    noModel: 'Elegir modelo',
    needsSource: 'Conecte la biblioteca o incluya los casos para preguntar.',
  },
  en: {
    title: 'Ask',
    lede: 'Answers from the open cases and the public library, with a numbered citation on every statement. The model runs on this computer: neither the questions nor the cases leave it.',
    question: 'Question',
    placeholder: 'Ask about the cases, reports, resolutions or precautionary measures…',
    placeholderFollowUp: 'Ask another question or for more detail…',
    send: 'Ask',
    stop: 'Stop',
    keys: 'Enter to ask · Shift + Enter, new line',
    scopeLabel: 'Where to look',
    scopeCases: (n: number) => (n === 1 ? 'Open cases (1)' : `Open cases (${n})`),
    scopeLibrary: 'Public library',
    scopeBoth: 'Cases and library',
    scopeCasesOnly: 'Cases only',
    scopeLibraryOnly: 'Library only',
    scopeNone: 'Choose where to look',
    libraryFilters: 'Library filters',
    done: 'Done',
    startWith: 'You could start with',
    suggestions: [
      'Summarize the urgent cases: what happened and what the people are asking for.',
      'Which open cases describe arrests without a warrant, and where did they happen?',
      'Which IACHR standards on arbitrary detention apply to the open detention cases?',
      'What precautionary measures did the IACHR grant to people imprisoned for political reasons?',
    ],
    orSearch: 'Rather read passages? Search the library',
    newChat: 'New conversation',
    searchLibrary: 'Search the library',
    you: 'Your question',
    finding: 'Searching the cases and the library…',
    reading: (n: number, secs: number) => (n ? `Reading ${n} sources and writing · ${secs} s` : `Reading the case overview and writing · ${secs} s`),
    stopped: 'Answer stopped. The partial text is kept.',
    empty: 'No sources were found for this question, so the model was not asked. Try other words or look in more places.',
    libraryDown: 'The library did not answer: this answer uses the open cases only.',
    brainDown: 'The local search service did not answer: this answer uses the open cases only, searched by words.',
    wordsOnly: 'The cases were searched by words only, not by meaning: the local search service did not answer.',
    answerReady: 'Answer ready.',
    sources: 'Sources',
    showSources: (n: number) => (n === 1 ? '1 source' : `${n} sources`),
    sourcesFor: (q: string) => `For “${q}”`,
    noSourcesYet: 'Each answer’s sources appear here, numbered as in the text.',
    noSources: 'This answer used only the overview of the open cases.',
    notCited: 'Not cited in the answer',
    caseTitle: (code: string) => `Case ${code}`,
    caseLabel: 'Testimony from an open case',
    openCase: 'Open the case',
    openCaseLabel: (code: string) => `Open case ${code}`,
    showInLibrary: 'Show in library',
    closeSources: 'Close sources',
    copy: 'Copy with sources',
    copied: 'Copied',
    notice: 'Generated by a local model from the numbered sources. Cases are testimonies, not established facts. Check every citation before using it.',
    fine: 'Answers only from the open cases and the library. Check every citation before using it.',
    citation: (n: number, title: string) => `Source ${n}: ${title}`,
    missingRef: (n: number) => `There is no source ${n}: the model cited something it did not receive.`,
    model: 'Local model',
    noModel: 'Choose a model',
    needsSource: 'Connect the library or include the cases to ask.',
  },
};

type Strings = (typeof S)['es'];
type LibStrings = (typeof LIBRARY_STRINGS)['es'];

interface Scope {
  cases: boolean;
  library: boolean;
  filters: FilterValues;
}

const sourceId = (turn: number, n: number) => `ask-src-${turn}-${n}`;

/** Numbers an answer cites, valid or not. */
const citedNumbers = (text: string) => new Set(citedParts(text, '').flatMap((p) => (p.kind === 'ref' ? [p.n] : [])));

const sourceTitle = (s: Strings, source: AskSource) =>
  source.kind === 'case' ? `${s.caseTitle(source.passage.code)} · ${source.passage.ref}` : source.passage.title;

/**
 * Ask: the conversation is the page, over two sources at once, the open cases (decrypted in this tab, so the
 * view needs the passkey) and the public library. A centred question box with suggestions to start; then the
 * thread with the question box pinned below it and, beside it, the sources of the selected answer, numbered as
 * cited: a case passage opens its case, a library passage its document or the same search in the Library.
 */
export function AskView({ intent }: { intent: Extract<Route, { view: 'ask' }> }) {
  const s = useStrings(S);
  const ls = useStrings(LIBRARY_STRINGS);
  const { locale, cases } = useAdmin();
  const brain = useBrain();
  const settings = useLocalModelSettings();
  const { turns, selected } = useAskThread();
  const [draft, setDraft] = useState('');
  const [scope, setScope] = useState<Scope>({ cases: true, library: true, filters: NO_FILTERS });
  const [sourcesOpen, setSourcesOpen] = useState(false);
  const [announce, setAnnounce] = useState('');
  const composerRef = useRef<HTMLTextAreaElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const pinned = useRef(true);

  const libraryReady = brain.status.state === 'ready';
  const health = brain.status.state === 'ready' ? brain.status.health : null;
  const ready = (scope.cases && cases.length > 0) || (scope.library && libraryReady);
  const last = turns.at(-1);
  const busy = isBusy(last);
  const shown = turns.find((t) => t.id === selected) ?? last;
  useElapsedTick(busy);

  // Embed the open cases before the first question, so it does not wait for them. The brain keeps nothing; the
  // vectors stay in this tab with the decrypted cases. If it is down, Ask retries and otherwise searches by words.
  useEffect(() => {
    if (cases.length) embedCases(cases, locale, brainEmbedder(brain.endpoint)).catch(() => undefined);
  }, [cases, locale, brain.endpoint]);

  const submit = (question: string) => {
    const q = question.trim();
    if (q.length < 2 || !ready) return;
    pinned.current = true;
    setDraft('');
    void ask({
      question: q,
      scope: { cases: scope.cases, library: scope.library, filters: toFilters(scope.filters) },
      cases,
      brainEndpoint: brain.endpoint,
      model: { endpoint: settings.endpoint, model: settings.model, apiKey: settings.apiKey },
      locale,
    });
  };

  useEffect(() => {
    headingRef.current?.focus();
  }, []);

  // Arrivals from the Library: ?ask= sends once there is somewhere to look; ?draft= fills the box. Each arrival
  // (a new `intent` object per navigation) acts once, even if the library reconnects later.
  const handled = useRef<object | null>(null);
  useEffect(() => {
    if (handled.current === intent) return;
    if (intent.draft) {
      handled.current = intent;
      // The address trims it; the reader goes on typing after "About “…”: ".
      setDraft(`${intent.draft} `);
      settleRoute({ view: 'ask' });
      requestAnimationFrame(() => {
        const el = composerRef.current;
        el?.focus();
        el?.setSelectionRange(el.value.length, el.value.length);
      });
    } else if (intent.ask && ready) {
      handled.current = intent;
      submit(intent.ask);
      settleRoute({ view: 'ask' });
    }
    // `intent` is a new object on every navigation, so each arrival runs once; `submit` reads current settings.
  }, [intent, ready]);

  // Status for screen readers: once per answer, not every streamed token.
  useEffect(() => {
    if (last?.phase === 'done') setAnnounce(s.answerReady);
    else if (last?.phase === 'searching') setAnnounce(s.finding);
  }, [last?.phase, last?.id, s]);

  // Follow the answer while it streams, unless the reader scrolled up to read something else.
  useLayoutEffect(() => {
    const el = scrollRef.current;
    if (el && pinned.current) el.scrollTop = el.scrollHeight;
  }, [turns]);

  const onScroll = () => {
    const el = scrollRef.current;
    if (el) pinned.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
  };

  const showSource = (turn: AskTurn, n: number) => {
    selectTurn(turn.id);
    setSourcesOpen(true);
    requestAnimationFrame(() => revealPassage(sourceId(turn.id, n)));
  };

  const newChat = () => {
    clearAskThread();
    setSourcesOpen(false);
    requestAnimationFrame(() => composerRef.current?.focus());
  };

  const composer = (
    <Composer
      s={s}
      inputRef={composerRef}
      value={draft}
      onChange={setDraft}
      onSubmit={() => submit(draft)}
      busy={busy}
      ready={ready}
      followUp={turns.length > 0}
      scopeControl={<ScopeControl s={s} ls={ls} scope={scope} onChange={setScope} caseCount={cases.length} health={health} />}
    />
  );
  const fine = (
    <div className="ask-fine">
      <p>{s.fine}</p>
      <ModelChip s={s} settings={settings} disabled={busy} />
    </div>
  );
  const problem =
    scope.library && brain.status.state === 'error' ? (
      <BrainProblem s={ls} error={brain.status.error} onRetry={() => brain.connect()} compact />
    ) : null;

  if (!turns.length) {
    return (
      <main className="ws-page ask ask-empty" aria-labelledby="ask-title">
        <div className="ask-start">
          <div className="ask-start-conn">
            <BrainStatus s={ls} brief />
          </div>
          <h1 id="ask-title" className="ask-start-title" ref={headingRef} tabIndex={-1}>
            {s.title}
          </h1>
          <p className="ask-start-lede">{s.lede}</p>
          {problem}
          {composer}
          {fine}
          <section className="ask-suggest" aria-labelledby="ask-suggest-title">
            <h2 id="ask-suggest-title" className="ask-suggest-title">
              {s.startWith}
            </h2>
            <ul>
              {s.suggestions.map((q) => (
                <li key={q}>
                  <button type="button" className="ask-suggest-btn" disabled={!ready} onClick={() => submit(q)}>
                    <Icon name="chat" small />
                    <span>{q}</span>
                    <Icon name="arrow" small />
                  </button>
                </li>
              ))}
            </ul>
          </section>
          <a className="ask-or-search" href={format({ view: 'library' })}>
            <Icon name="book" small />
            {s.orSearch}
          </a>
        </div>
      </main>
    );
  }

  return (
    <main className="ws-page ask" aria-labelledby="ask-title">
      <header className="ask-head">
        <h1 id="ask-title" className="ask-title" ref={headingRef} tabIndex={-1}>
          {s.title}
        </h1>
        <div className="ask-head-tools">
          <BrainStatus s={ls} brief />
          <a className="btn btn-quiet ask-head-btn" href={format({ view: 'library' })}>
            <Icon name="book" small />
            {s.searchLibrary}
          </a>
          <button type="button" className="btn btn-line ask-head-btn" onClick={newChat}>
            <Icon name="plus" small />
            {s.newChat}
          </button>
        </div>
      </header>
      <p className="sr-only" role="status">
        {announce}
      </p>

      <div className="ask-body" data-sources-open={sourcesOpen || undefined}>
        <section className="ask-col" aria-label={s.title}>
          <div className="ask-scroll" ref={scrollRef} onScroll={onScroll}>
            <ol className="ask-thread">
              {turns.map((t) => (
                <Turn
                  key={t.id}
                  s={s}
                  ls={ls}
                  turn={t}
                  selected={t.id === shown?.id}
                  modelEndpoint={settings.endpoint}
                  onCite={(n) => showSource(t, n)}
                  onSources={() => {
                    selectTurn(t.id);
                    setSourcesOpen(true);
                  }}
                  onRetryLibrary={() => brain.connect()}
                />
              ))}
            </ol>
          </div>
          <div className="ask-dock">
            {problem}
            {composer}
            {fine}
          </div>
        </section>
        <SourcesPanel s={s} turn={shown} onClose={() => setSourcesOpen(false)} />
      </div>
    </main>
  );
}

/** Re-renders every second while an answer is being written, for the elapsed time. */
function useElapsedTick(active: boolean) {
  const [, setTick] = useState(0);
  useEffect(() => {
    if (!active) return;
    const timer = window.setInterval(() => setTick((n) => n + 1), 1000);
    return () => window.clearInterval(timer);
  }, [active]);
}

/** Where a question looks: the open cases, the library (with its filters), or both. */
function ScopeControl({
  s,
  ls,
  scope,
  onChange,
  caseCount,
  health,
}: {
  s: Strings;
  ls: LibStrings;
  scope: Scope;
  onChange(scope: Scope): void;
  caseCount: number;
  health: BrainHealth | null;
}) {
  const chips = filterChips(ls, scope.filters);
  const where = scope.cases && scope.library ? s.scopeBoth : scope.cases ? s.scopeCasesOnly : scope.library ? s.scopeLibraryOnly : s.scopeNone;
  const label = scope.library && chips.length ? `${where} · ${chips.map((c) => c.label).join(' · ')}` : where;
  return (
    <div className="lib-filters">
      <Popover
        label={s.scopeLabel}
        className="ask-scope"
        trigger={
          <>
            <Icon name="layers" small />
            <span className="ask-scope-label">{label}</span>
            <Icon name="chevron" small />
          </>
        }
      >
        {(close) => (
          <div className="ask-scope-pop">
            <fieldset className="ask-scope-sources">
              <legend className="lib-pop-label">{s.scopeLabel}</legend>
              <label className="ask-check">
                <input type="checkbox" checked={scope.cases} onChange={(e) => onChange({ ...scope, cases: e.target.checked })} />
                {s.scopeCases(caseCount)}
              </label>
              <label className="ask-check">
                <input type="checkbox" checked={scope.library} onChange={(e) => onChange({ ...scope, library: e.target.checked })} />
                {s.scopeLibrary}
              </label>
            </fieldset>
            {scope.library && health ? (
              <>
                <p className="lib-pop-label ask-scope-filters">{s.libraryFilters}</p>
                <FilterFields s={ls} health={health} values={scope.filters} onChange={(filters) => onChange({ ...scope, filters })} />
              </>
            ) : null}
            <div className="lib-filters-foot">
              <button
                type="button"
                className="lib-link"
                disabled={!chips.length}
                onClick={() => onChange({ ...scope, filters: NO_FILTERS })}
              >
                {ls.clear}
              </button>
              <button type="button" className="btn btn-quiet lib-filters-done" onClick={close}>
                {s.done}
              </button>
            </div>
          </div>
        )}
      </Popover>
    </div>
  );
}

function Composer({
  s,
  inputRef,
  value,
  onChange,
  onSubmit,
  busy,
  ready,
  followUp,
  scopeControl,
}: {
  s: Strings;
  inputRef: RefObject<HTMLTextAreaElement | null>;
  value: string;
  onChange(value: string): void;
  onSubmit(): void;
  busy: boolean;
  ready: boolean;
  followUp: boolean;
  scopeControl: ReactNode;
}) {
  const id = useId();

  // Grows with the question, up to about eight lines.
  useLayoutEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 220)}px`;
  }, [value, inputRef]);

  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key !== 'Enter' || e.shiftKey || e.nativeEvent.isComposing) return;
    e.preventDefault();
    if (!busy) onSubmit();
  };
  const send = (e: FormEvent) => {
    e.preventDefault();
    if (!busy) onSubmit();
  };

  return (
    <form className="ask-composer" onSubmit={send} noValidate>
      <label className="sr-only" htmlFor={id}>
        {s.question}
      </label>
      <textarea
        id={id}
        ref={inputRef}
        className="ask-input"
        rows={1}
        value={value}
        placeholder={followUp ? s.placeholderFollowUp : s.placeholder}
        aria-describedby={`${id}-keys`}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={onKeyDown}
      />
      <div className="ask-composer-bar">
        {scopeControl}
        <span className="ask-keys" id={`${id}-keys`}>
          {ready ? s.keys : s.needsSource}
        </span>
        {busy ? (
          <button type="button" className="ask-send ask-stop" onClick={stopAsking} aria-label={s.stop}>
            <Icon name="stop" small />
          </button>
        ) : (
          <button type="submit" className="ask-send" disabled={!ready || value.trim().length < 2} aria-label={s.send}>
            <Icon name="send" small />
          </button>
        )}
      </div>
    </form>
  );
}

/** The local model in use, opening its address, model and key in a popover. */
function ModelChip({ s, settings, disabled }: { s: Strings; settings: LocalModelSettings; disabled: boolean }) {
  const [error, setError] = useState<LocalModelError | null>(null);
  return (
    <Popover
      label={s.model}
      className="ask-model"
      wrapClassName="ask-model-wrap"
      trigger={
        <>
          <span className="ask-model-dot" aria-hidden="true" />
          <span className="ask-model-name num">{settings.model || s.noModel}</span>
          <Icon name="chevron" small />
        </>
      }
    >
      {() => (
        <div className="ask-model-pop">
          <p className="lib-pop-label">{s.model}</p>
          <LocalModelFields settings={settings} disabled={disabled} onError={setError} onFound={() => setError(null)} />
          {error ? <LocalModelErrorNote error={error} endpoint={settings.endpoint} /> : null}
        </div>
      )}
    </Popover>
  );
}

function Turn({
  s,
  ls,
  turn,
  selected,
  modelEndpoint,
  onCite,
  onSources,
  onRetryLibrary,
}: {
  s: Strings;
  ls: LibStrings;
  turn: AskTurn;
  selected: boolean;
  modelEndpoint: string;
  onCite(n: number): void;
  onSources(): void;
  onRetryLibrary(): void;
}) {
  const [copyState, copy] = useCopy();
  const paragraphs = toParagraphs(turn.text);
  const count = turn.sources.length;
  const writing = turn.phase === 'generating' && !paragraphs.length;
  const elapsed = turn.askedAt ? Math.max(0, Math.round((Date.now() - turn.askedAt) / 1000)) : 0;
  const searchNote =
    turn.phase === 'searching'
      ? null
      : turn.libraryError
        ? turn.caseSearch === 'words'
          ? s.brainDown
          : s.libraryDown
        : turn.caseSearch === 'words'
          ? s.wordsOnly
          : null;

  const copyAnswer = () => {
    const sources = turn.sources
      .map((src, i) => `[${i + 1}] ${src.kind === 'case' ? `${s.caseTitle(src.passage.code)}, ${src.passage.ref} ${src.passage.prompt}` : formatCitation(src.passage, 'text')}`)
      .join('\n');
    copy(`${turn.question}\n\n${paragraphs.join('\n\n')}\n\n${s.sources}\n${sources}\n\n${s.notice}`);
  };

  return (
    <li className="ask-turn">
      <div className="ask-q">
        <p className="sr-only">{s.you}</p>
        <p className="ask-q-text">{turn.question}</p>
      </div>
      <div className="ask-a" data-selected={selected || undefined} aria-busy={isBusy(turn)}>
        {turn.phase === 'searching' || writing ? (
          <p className="ask-a-status num">
            <span className="ask-pulse" aria-hidden="true" />
            {turn.phase === 'searching' ? s.finding : s.reading(count, elapsed)}
          </p>
        ) : null}
        {searchNote ? <p className="ask-a-note">{searchNote}</p> : null}
        {paragraphs.length ? (
          <div className="ask-a-text">
            {paragraphs.map((p, i) => (
              <p key={i}>
                <Cited s={s} text={p} sources={turn.sources} onCite={onCite} />
              </p>
            ))}
          </div>
        ) : null}
        {turn.phase === 'stopped' ? <p className="ask-a-note">{s.stopped}</p> : null}
        {turn.phase === 'empty' ? <p className="ask-a-note">{s.empty}</p> : null}
        {turn.phase === 'error' && turn.error instanceof LocalModelError ? (
          <LocalModelErrorNote error={turn.error} endpoint={modelEndpoint} />
        ) : null}
        {turn.phase === 'error' && turn.error instanceof BrainError ? (
          <BrainProblem s={ls} error={turn.error} onRetry={onRetryLibrary} compact />
        ) : null}
        {turn.phase !== 'searching' && (count || paragraphs.length) ? (
          <div className="ask-a-foot">
            {count ? (
              <button type="button" className="ask-a-sources" aria-pressed={selected} onClick={onSources}>
                <Icon name="book" small />
                {s.showSources(count)}
              </button>
            ) : null}
            {paragraphs.length && (turn.phase === 'done' || turn.phase === 'stopped') ? (
              <button type="button" className="btn btn-quiet ask-a-copy" onClick={copyAnswer}>
                <Icon name={copyState === 'copied' ? 'check' : 'copy'} small />
                {copyState === 'copied' ? s.copied : s.copy}
              </button>
            ) : null}
          </div>
        ) : null}
      </div>
    </li>
  );
}

/** Case codes in plain text as links that open the case. */
function WithCaseLinks({ s, text }: { s: Strings; text: string }) {
  const parts: ReactNode[] = [];
  let at = 0;
  for (const match of text.matchAll(CASE_CODE)) {
    if (match.index > at) parts.push(text.slice(at, match.index));
    parts.push(
      <a key={match.index} className="ask-case-link num" href={format({ view: 'queue', code: match[0] })} aria-label={s.openCaseLabel(match[0])}>
        {match[0]}
      </a>,
    );
    at = match.index + match[0].length;
  }
  if (at < text.length) parts.push(text.slice(at));
  return <>{parts}</>;
}

/** Answer text with its [n] markers as numbered buttons that open the source, and case codes as links. */
function Cited({ s, text, sources, onCite }: { s: Strings; text: string; sources: readonly AskSource[]; onCite(n: number): void }) {
  return (
    <>
      {citedParts(text, '').map((part, i) =>
        part.kind === 'text' ? (
          <WithCaseLinks key={i} s={s} text={part.text} />
        ) : part.n >= 1 && part.n <= sources.length ? (
          <button
            key={i}
            type="button"
            className="ask-ref num"
            data-kind={sources[part.n - 1]!.kind}
            aria-label={s.citation(part.n, sourceTitle(s, sources[part.n - 1]!))}
            title={sourceTitle(s, sources[part.n - 1]!)}
            onClick={() => onCite(part.n)}
          >
            {part.n}
          </button>
        ) : (
          <span key={i} className="ask-ref ask-ref-missing num" title={s.missingRef(part.n)}>
            {part.n}
            <span className="sr-only"> ({s.missingRef(part.n)})</span>
          </span>
        ),
      )}
    </>
  );
}

/** The selected answer's sources, numbered as cited: case passages first, then library passages. */
function SourcesPanel({ s, turn, onClose }: { s: Strings; turn: AskTurn | undefined; onClose(): void }) {
  const terms = useMemo(() => queryTerms(turn?.question ?? ''), [turn?.question]);
  const cited = useMemo(() => citedNumbers(turn?.text ?? ''), [turn?.text]);
  const sources = turn?.sources ?? [];
  const settled = turn?.phase === 'done' || turn?.phase === 'stopped';
  return (
    <aside className="ask-sources" aria-labelledby="ask-sources-title">
      <header className="ask-sources-head">
        <h2 id="ask-sources-title" className="ask-sources-title">
          {s.sources}
          {sources.length ? <span className="num ask-sources-count">{sources.length}</span> : null}
        </h2>
        <button type="button" className="ask-sources-close" onClick={onClose} aria-label={s.closeSources}>
          <Icon name="close" small />
        </button>
      </header>
      {turn ? <p className="ask-sources-for">{s.sourcesFor(turn.question)}</p> : null}
      <div className="ask-sources-scroll">
        {sources.length ? (
          <ol className="ask-src-list">
            {sources.map((source, i) => {
              const n = i + 1;
              const id = sourceId(turn!.id, n);
              const isCited = cited.has(n);
              return (
                <li key={source.kind === 'case' ? source.passage.id : source.passage.chunkId}>
                  <article
                    id={id}
                    className="ask-src"
                    data-kind={source.kind}
                    tabIndex={-1}
                    data-cited={isCited || undefined}
                    data-uncited={(settled && !isCited) || undefined}
                    aria-labelledby={`${id}-t`}
                  >
                    <span className="num carbon ask-src-n" aria-hidden="true">
                      {n}
                    </span>
                    <div className="ask-src-body">
                      {source.kind === 'case' ? (
                        <CaseSource s={s} id={id} passage={source.passage} terms={terms} />
                      ) : (
                        <>
                          <h3 className="ask-src-title" id={`${id}-t`}>
                            {source.passage.title}
                          </h3>
                          <PassageMeta passage={source.passage} />
                          <PassageText text={source.passage.text} terms={terms} max={300} />
                        </>
                      )}
                      {settled && !isCited ? <p className="ask-src-uncited">{s.notCited}</p> : null}
                      <div className="lib-hit-actions">
                        {source.kind === 'case' ? (
                          <a className="btn btn-quiet lib-action" href={format({ view: 'queue', code: source.passage.code })}>
                            <Icon name="inbox" small />
                            {s.openCase}
                          </a>
                        ) : (
                          <>
                            <SourceActions passage={source.passage} />
                            <a
                              className="btn btn-quiet lib-action"
                              href={format({ view: 'library', q: source.passage.docSymbol.trim() || source.passage.title.trim() })}
                            >
                              <Icon name="book" small />
                              {s.showInLibrary}
                            </a>
                          </>
                        )}
                      </div>
                    </div>
                  </article>
                </li>
              );
            })}
          </ol>
        ) : (
          <p className="ask-sources-empty">
            {turn?.phase === 'searching' ? s.finding : turn && turn.phase !== 'empty' ? s.noSources : s.noSourcesYet}
          </p>
        )}
      </div>
    </aside>
  );
}

/** A case passage: the case and the question it answers, then the answer as the person gave it. */
function CaseSource({ s, id, passage, terms }: { s: Strings; id: string; passage: CasePassage; terms: readonly string[] }) {
  return (
    <>
      <h3 className="ask-src-title" id={`${id}-t`}>
        <span className="num carbon">{passage.code}</span> · {passage.ref} {passage.prompt}
      </h3>
      <p className="lib-meta">
        <span className="lib-meta-org">{s.caseLabel}</span>
        <span>{passage.category}</span>
        <span>{passage.section}</span>
      </p>
      <PassageText text={passage.text} terms={terms} max={360} />
    </>
  );
}
