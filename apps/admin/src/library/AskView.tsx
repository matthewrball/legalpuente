import type { BrainHealth, BrainPassage } from '@legalpuente/schema';
import { Icon } from '@legalpuente/ui/Icon';
import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent, type RefObject } from 'react';
import { LocalModelError, toParagraphs } from '../draft/localModel';
import { LocalModelErrorNote, LocalModelFields, useLocalModelSettings, type LocalModelSettings } from '../draft/LocalModelSettings';
import { useCopy } from '../draft/useCopy';
import { format, settleRoute, type Route } from '../route';
import { useAdmin, useStrings } from '../store';
import './ask.css';
import { ask, clearAskThread, isBusy, selectTurn, stopAsking, useAskThread, type AskTurn } from './askThread';
import { BrainError } from './brainClient';
import { useBrain } from './brainContext';
import './library.css';
import { BrainProblem, BrainStatus, filterChips, Filters, NO_FILTERS, Popover, toFilters, type FilterValues } from './parts';
import { PassageMeta, PassageText, revealPassage, SourceActions } from './Passage';
import { citedParts, formatCitation, queryTerms } from './passages';
import { LIBRARY_STRINGS } from './strings';

const S = {
  es: {
    title: 'Preguntar a la biblioteca',
    lede: 'Respuestas escritas solo con los pasajes de la biblioteca pública, con una cita numerada en cada afirmación. El modelo corre en esta computadora: ninguna pregunta sale de ella.',
    question: 'Pregunta',
    placeholder: 'Pregunte sobre informes, resoluciones o medidas cautelares…',
    placeholderFollowUp: 'Haga otra pregunta o pida más detalle…',
    send: 'Preguntar',
    stop: 'Detener',
    keys: 'Intro para preguntar · Mayús + Intro, línea nueva',
    scopeAll: 'Toda la biblioteca',
    scope: (labels: string[]) => labels.join(' · '),
    startWith: 'Puede empezar por',
    suggestions: [
      '¿Qué medidas cautelares otorgó la CIDH a personas presas por razones políticas?',
      '¿Qué dicen los informes de Naciones Unidas sobre la privación de la nacionalidad?',
      '¿Qué documentaron los informes sobre la tortura de personas detenidas en 2018?',
      '¿Qué restricciones a la libertad religiosa registraron los informes desde 2022?',
    ],
    orSearch: '¿Prefiere leer pasajes? Busque en la biblioteca',
    newChat: 'Nueva conversación',
    searchLibrary: 'Buscar en la biblioteca',
    you: 'Su pregunta',
    finding: 'Buscando pasajes en la biblioteca…',
    reading: (n: number, secs: number) => `Leyendo ${n} pasajes y redactando · ${secs} s`,
    stopped: 'Respuesta detenida. El texto parcial se conserva.',
    empty: 'La biblioteca no encontró pasajes para esta pregunta, así que no se consultó al modelo. Pruebe con otras palabras o amplíe el alcance.',
    done: 'Respuesta lista.',
    sources: 'Fuentes',
    showSources: (n: number) => (n === 1 ? '1 fuente' : `${n} fuentes`),
    sourcesFor: (q: string) => `Para «${q}»`,
    noSourcesYet: 'Las fuentes de cada respuesta aparecen aquí, numeradas como en el texto.',
    notCited: 'No citada en la respuesta',
    showInLibrary: 'Ver en la biblioteca',
    closeSources: 'Cerrar las fuentes',
    copy: 'Copiar con fuentes',
    copied: 'Copiada',
    notice: 'Generada por un modelo local a partir de los pasajes numerados. Verifique cada cita en la fuente antes de usarla.',
    fine: 'Responde solo con pasajes de la biblioteca. Verifique cada cita antes de usarla.',
    citation: (n: number, title: string) => `Fuente ${n}: ${title}`,
    missingRef: (n: number) => `No hay fuente ${n}: el modelo citó un pasaje que no recibió.`,
    model: 'Modelo local',
    modelNamed: (m: string) => m,
    noModel: 'Elegir modelo',
    needsLibrary: 'Conecte la biblioteca para preguntar.',
  },
  en: {
    title: 'Ask the library',
    lede: 'Answers written only from the public library’s passages, with a numbered citation on every statement. The model runs on this computer: no question leaves it.',
    question: 'Question',
    placeholder: 'Ask about reports, resolutions or precautionary measures…',
    placeholderFollowUp: 'Ask another question or for more detail…',
    send: 'Ask',
    stop: 'Stop',
    keys: 'Enter to ask · Shift + Enter, new line',
    scopeAll: 'Whole library',
    scope: (labels: string[]) => labels.join(' · '),
    startWith: 'You could start with',
    suggestions: [
      'What precautionary measures did the IACHR grant to people imprisoned for political reasons?',
      'What do United Nations reports say about deprivation of nationality?',
      'What did the reports document about the torture of people detained in 2018?',
      'What restrictions on religious freedom have the reports recorded since 2022?',
    ],
    orSearch: 'Rather read passages? Search the library',
    newChat: 'New conversation',
    searchLibrary: 'Search the library',
    you: 'Your question',
    finding: 'Finding passages in the library…',
    reading: (n: number, secs: number) => `Reading ${n} passages and writing · ${secs} s`,
    stopped: 'Answer stopped. The partial text is kept.',
    empty: 'The library found no passages for this question, so the model was not asked. Try other words or widen the scope.',
    done: 'Answer ready.',
    sources: 'Sources',
    showSources: (n: number) => (n === 1 ? '1 source' : `${n} sources`),
    sourcesFor: (q: string) => `For “${q}”`,
    noSourcesYet: 'Each answer’s sources appear here, numbered as in the text.',
    notCited: 'Not cited in the answer',
    showInLibrary: 'Show in library',
    closeSources: 'Close sources',
    copy: 'Copy with sources',
    copied: 'Copied',
    notice: 'Generated by a local model from the numbered passages. Check every citation against the source before using it.',
    fine: 'Answers only from library passages. Check every citation before using it.',
    citation: (n: number, title: string) => `Source ${n}: ${title}`,
    missingRef: (n: number) => `There is no source ${n}: the model cited a passage it did not receive.`,
    model: 'Local model',
    modelNamed: (m: string) => m,
    noModel: 'Choose a model',
    needsLibrary: 'Connect the library to ask.',
  },
};

type Strings = (typeof S)['es'];
type LibStrings = (typeof LIBRARY_STRINGS)['es'];

const sourceId = (turn: number, n: number) => `ask-src-${turn}-${n}`;

/** Numbers an answer cites, valid or not. */
const citedNumbers = (text: string) => new Set(citedParts(text, '').flatMap((p) => (p.kind === 'ref' ? [p.n] : [])));

/**
 * Ask the library: the conversation is the page. A centred question box with suggestions to start; then the
 * thread with the question box pinned below it and, beside it, the sources of the selected answer, numbered as
 * cited. Search lives in the Library view, one link away in both directions.
 */
export function AskView({ intent }: { intent: Extract<Route, { view: 'ask' }> }) {
  const s = useStrings(S);
  const ls = useStrings(LIBRARY_STRINGS);
  const { locale } = useAdmin();
  const brain = useBrain();
  const settings = useLocalModelSettings();
  const { turns, selected } = useAskThread();
  const [draft, setDraft] = useState('');
  const [scope, setScope] = useState<FilterValues>(NO_FILTERS);
  const [sourcesOpen, setSourcesOpen] = useState(false);
  const [announce, setAnnounce] = useState('');
  const composerRef = useRef<HTMLTextAreaElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const pinned = useRef(true);

  const ready = brain.status.state === 'ready';
  const health = brain.status.state === 'ready' ? brain.status.health : null;
  const last = turns.at(-1);
  const busy = isBusy(last);
  const shown = turns.find((t) => t.id === selected) ?? last;
  useElapsedTick(busy);

  const submit = (question: string) => {
    const q = question.trim();
    if (q.length < 2 || !ready) return;
    pinned.current = true;
    setDraft('');
    void ask({
      question: q,
      filters: toFilters(scope),
      brainEndpoint: brain.endpoint,
      model: { endpoint: settings.endpoint, model: settings.model, apiKey: settings.apiKey },
      locale,
    });
  };

  useEffect(() => {
    headingRef.current?.focus();
  }, []);

  // Arrivals from the Library: ?ask= sends once the library is connected; ?draft= fills the box. Each arrival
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
  }, [intent, ready]);

  // Status for screen readers: once per answer, not every streamed token.
  useEffect(() => {
    if (last?.phase === 'done') setAnnounce(s.done);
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
      ls={ls}
      inputRef={composerRef}
      value={draft}
      onChange={setDraft}
      onSubmit={() => submit(draft)}
      busy={busy}
      ready={ready}
      followUp={turns.length > 0}
      scope={scope}
      onScope={setScope}
      health={health}
    />
  );
  const fine = (
    <div className="ask-fine">
      <p>{s.fine}</p>
      <ModelChip s={s} settings={settings} disabled={busy} />
    </div>
  );
  const problem =
    brain.status.state === 'error' ? <BrainProblem s={ls} error={brain.status.error} onRetry={() => brain.connect()} compact /> : null;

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

function Composer({
  s,
  ls,
  inputRef,
  value,
  onChange,
  onSubmit,
  busy,
  ready,
  followUp,
  scope,
  onScope,
  health,
}: {
  s: Strings;
  ls: LibStrings;
  inputRef: RefObject<HTMLTextAreaElement | null>;
  value: string;
  onChange(value: string): void;
  onSubmit(): void;
  busy: boolean;
  ready: boolean;
  followUp: boolean;
  scope: FilterValues;
  onScope(values: FilterValues): void;
  health: BrainHealth | null;
}) {
  const id = useId();
  const chips = filterChips(ls, scope);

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
        {health ? (
          <Filters
            s={ls}
            health={health}
            values={scope}
            onChange={onScope}
            chips={false}
            className="ask-scope"
            trigger={
              <>
                <Icon name="layers" small />
                <span className="ask-scope-label">{chips.length ? s.scope(chips.map((c) => c.label)) : s.scopeAll}</span>
                <Icon name="chevron" small />
              </>
            }
          />
        ) : null}
        <span className="ask-keys" id={`${id}-keys`}>
          {ready ? s.keys : s.needsLibrary}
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
          <span className="ask-model-name num">{settings.model ? s.modelNamed(settings.model) : s.noModel}</span>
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
  const count = turn.passages.length;
  const writing = turn.phase === 'generating' && !paragraphs.length;
  const elapsed = turn.askedAt ? Math.max(0, Math.round((Date.now() - turn.askedAt) / 1000)) : 0;

  const copyAnswer = () => {
    const sources = turn.passages.map((p, i) => `[${i + 1}] ${formatCitation(p, 'text')}`).join('\n');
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
        {paragraphs.length ? (
          <div className="ask-a-text">
            {paragraphs.map((p, i) => (
              <p key={i}>
                <Cited s={s} text={p} passages={turn.passages} onCite={onCite} />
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
        {count && turn.phase !== 'searching' ? (
          <div className="ask-a-foot">
            <button type="button" className="ask-a-sources" aria-pressed={selected} onClick={onSources}>
              <Icon name="book" small />
              {s.showSources(count)}
            </button>
            {paragraphs.length && !isBusy(turn) ? (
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

/** Answer text with its [n] markers as numbered buttons that open the passage among the sources. */
function Cited({ s, text, passages, onCite }: { s: Strings; text: string; passages: readonly BrainPassage[]; onCite(n: number): void }) {
  return (
    <>
      {citedParts(text, '').map((part, i) =>
        part.kind === 'text' ? (
          <span key={i}>{part.text}</span>
        ) : part.n >= 1 && part.n <= passages.length ? (
          <button
            key={i}
            type="button"
            className="ask-ref num"
            aria-label={s.citation(part.n, passages[part.n - 1]!.title)}
            title={passages[part.n - 1]!.title}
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

/** The selected answer's passages, numbered as cited; each opens its source or the same search in the Library. */
function SourcesPanel({ s, turn, onClose }: { s: Strings; turn: AskTurn | undefined; onClose(): void }) {
  const terms = useMemo(() => queryTerms(turn?.question ?? ''), [turn?.question]);
  const cited = useMemo(() => citedNumbers(turn?.text ?? ''), [turn?.text]);
  const passages = turn?.passages ?? [];
  const settled = turn?.phase === 'done' || turn?.phase === 'stopped';
  return (
    <aside className="ask-sources" aria-labelledby="ask-sources-title">
      <header className="ask-sources-head">
        <h2 id="ask-sources-title" className="ask-sources-title">
          {s.sources}
          {passages.length ? <span className="num ask-sources-count">{passages.length}</span> : null}
        </h2>
        <button type="button" className="ask-sources-close" onClick={onClose} aria-label={s.closeSources}>
          <Icon name="close" small />
        </button>
      </header>
      {turn ? <p className="ask-sources-for">{s.sourcesFor(turn.question)}</p> : null}
      <div className="ask-sources-scroll">
        {passages.length ? (
          <ol className="ask-src-list">
            {passages.map((p, i) => {
              const n = i + 1;
              const isCited = cited.has(n);
              return (
                <li key={p.chunkId}>
                  <article
                    id={sourceId(turn!.id, n)}
                    className="ask-src"
                    tabIndex={-1}
                    data-cited={isCited || undefined}
                    data-uncited={(settled && !isCited) || undefined}
                    aria-labelledby={`${sourceId(turn!.id, n)}-t`}
                  >
                    <span className="num carbon ask-src-n" aria-hidden="true">
                      {n}
                    </span>
                    <div className="ask-src-body">
                      <h3 className="ask-src-title" id={`${sourceId(turn!.id, n)}-t`}>
                        {p.title}
                      </h3>
                      <PassageMeta passage={p} />
                      <PassageText text={p.text} terms={terms} max={300} />
                      {settled && !isCited ? <p className="ask-src-uncited">{s.notCited}</p> : null}
                      <div className="lib-hit-actions">
                        <SourceActions passage={p} />
                        <a className="btn btn-quiet lib-action" href={format({ view: 'library', q: p.docSymbol.trim() || p.title.trim() })}>
                          <Icon name="book" small />
                          {s.showInLibrary}
                        </a>
                      </div>
                    </div>
                  </article>
                </li>
              );
            })}
          </ol>
        ) : (
          <p className="ask-sources-empty">{turn?.phase === 'searching' ? s.finding : s.noSourcesYet}</p>
        )}
      </div>
    </aside>
  );
}
