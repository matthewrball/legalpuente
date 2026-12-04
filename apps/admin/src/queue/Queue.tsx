import { tr, type Locale } from '@legalpuente/schema';
import { Icon, type IconName } from '@legalpuente/ui/Icon';
import { useDeferredValue, useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type ToggleEvent } from 'react';
import { confirmLeave } from '../case/guard';
import { STATUS_LABEL } from '../case/strings';
import type { OpenedCase, UnreadableCase } from '../model';
import { useViewLabel } from '../shell';
import type { SimilarityReason } from '../similarity';
import { useAdmin, useStrings } from '../store';
import {
  absoluteTime,
  activeFilterCount,
  applyFilters,
  filterOptions,
  groupCases,
  kindLabel,
  NO_FILTERS,
  orgGroups,
  relativeTime,
  sortCases,
  type FilterOption,
  type Filters,
  type GroupKey,
  type SortKey,
} from './logic';
import { caseView, inView, SIDEBAR_VIEWS, useCaseView, viewCounts, type CaseView } from './views';
import './queue.css';

const S = {
  es: {
    shown: (n: number, total: number) => (n === total ? `${total}` : `${n} de ${total}`),
    shownLabel: (n: number, total: number) => (n === total ? `${total} casos` : `${n} de ${total} casos`),
    view: 'Vista',
    refresh: 'Actualizar',
    refreshing: 'Actualizando…',
    loadErrors: {
      unauthenticated: 'Su sesión venció. Recargue la página para volver a entrar.',
      unreachable: 'No se pudieron cargar los casos. Revise la conexión y pulse Actualizar.',
    } as Record<string, string>,
    search: 'Buscar casos',
    searchPlaceholder: 'Código o cualquier palabra',
    searchKey: 'Pulse / para buscar',
    filters: 'Filtrar y agrupar',
    filtersCount: (n: number) => (n === 1 ? '1 filtro activo' : `${n} filtros activos`),
    clearAll: 'Quitar filtros',
    clearSearch: 'Borrar búsqueda',
    sort: 'Orden',
    sorts: {
      urgent: 'Urgentes primero',
      newest: 'Más recientes',
      oldest: 'Más antiguos',
      updated: 'Actividad reciente',
    } satisfies Record<SortKey, string>,
    group: 'Agrupar',
    groups: {
      none: 'Sin agrupar',
      status: 'Por estado',
      instrument: 'Por formulario',
      group: 'Por grupo del equipo',
      related: 'Casos relacionados',
    } satisfies Record<GroupKey, string>,
    kindFilter: 'Tipo de caso',
    groupFilter: 'Grupo del equipo',
    urgentOnly: 'Solo urgentes',
    urgent: 'Urgente',
    urgentLabel: 'Urgente: dice que su vida o seguridad corre peligro ahora',
    newCase: 'Nuevo, sin revisar',
    addition: 'Añadido',
    additionLabel: (code: string) => `Añade información al caso ${code}`,
    evidence: (n: number) => (n === 1 ? '1 prueba' : `${n} pruebas`),
    received: (when: string) => `Recibido ${when}`,
    relatedHint: 'Agrupados por lugar, período, responsables y parecido del relato.',
    loading: 'Abriendo los casos…',
    emptyTitle: 'Todavía no hay casos',
    emptyBody: 'Los relatos que lleguen desde la app aparecerán aquí, ya abiertos con su llave.',
    emptyViewTitle: (view: string) => `No hay casos en «${view}»`,
    emptyViewBody: 'Cuando un caso pase a esta vista aparecerá aquí.',
    showAll: 'Ver todos los casos',
    noMatchTitle: 'Ningún caso coincide',
    noMatchBody: 'Pruebe con otra palabra o quite algunos filtros.',
    unreadable: (n: number) => (n === 1 ? '1 caso que no se puede abrir' : `${n} casos que no se pueden abrir`),
    unreadableHelp: 'Estos envíos existen en el servidor, pero esta llave no puede leerlos.',
    reasons: {
      other_key: 'Sellado con otra llave de testimonios',
      invalid: 'Contenido dañado o en un formato que no se reconoce',
    } satisfies Record<UnreadableCase['reason'], string>,
  },
  en: {
    shown: (n: number, total: number) => (n === total ? `${total}` : `${n} of ${total}`),
    shownLabel: (n: number, total: number) => (n === total ? `${total} cases` : `${n} of ${total} cases`),
    view: 'View',
    refresh: 'Refresh',
    refreshing: 'Refreshing…',
    loadErrors: {
      unauthenticated: 'Your session expired. Reload the page to sign in again.',
      unreachable: 'Could not load the cases. Check your connection and press Refresh.',
    } as Record<string, string>,
    search: 'Search cases',
    searchPlaceholder: 'Code or any word',
    searchKey: 'Press / to search',
    filters: 'Filter and group',
    filtersCount: (n: number) => (n === 1 ? '1 active filter' : `${n} active filters`),
    clearAll: 'Clear filters',
    clearSearch: 'Clear search',
    sort: 'Sort',
    sorts: {
      urgent: 'Urgent first',
      newest: 'Newest',
      oldest: 'Oldest',
      updated: 'Recent activity',
    } satisfies Record<SortKey, string>,
    group: 'Group',
    groups: {
      none: 'No grouping',
      status: 'By status',
      instrument: 'By form',
      group: 'By team group',
      related: 'Related cases',
    } satisfies Record<GroupKey, string>,
    kindFilter: 'Case type',
    groupFilter: 'Team group',
    urgentOnly: 'Urgent only',
    urgent: 'Urgent',
    urgentLabel: 'Urgent: says their life or safety is in danger right now',
    newCase: 'New, not reviewed',
    addition: 'Addition',
    additionLabel: (code: string) => `Adds information to case ${code}`,
    evidence: (n: number) => (n === 1 ? '1 file' : `${n} files`),
    received: (when: string) => `Received ${when}`,
    relatedHint: 'Grouped by place, period, perpetrators and similar accounts.',
    loading: 'Opening the cases…',
    emptyTitle: 'No cases yet',
    emptyBody: 'Accounts sent from the app will appear here, already opened with your key.',
    emptyViewTitle: (view: string) => `No cases in “${view}”`,
    emptyViewBody: 'When a case moves into this view it will appear here.',
    showAll: 'See all cases',
    noMatchTitle: 'No cases match',
    noMatchBody: 'Try another word or remove some filters.',
    unreadable: (n: number) => (n === 1 ? '1 case that cannot be opened' : `${n} cases that cannot be opened`),
    unreadableHelp: 'These submissions are on the server, but this key cannot read them.',
    reasons: {
      other_key: 'Sealed to another testimony key',
      invalid: 'Damaged content or a format that is not recognized',
    } satisfies Record<UnreadableCase['reason'], string>,
  },
};

type Strings = (typeof S)['es'];

/** Relative dates refresh on this interval. */
const CLOCK_MS = 60_000;

function useNow(): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), CLOCK_MS);
    return () => clearInterval(timer);
  }, []);
  return now;
}

function toggle<T>(list: readonly T[], value: T): T[] {
  return list.includes(value) ? list.filter((v) => v !== value) : [...list, value];
}

/** Typing in a field, or a modal open: single-letter shortcuts stand down. */
function typing(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null;
  return Boolean(el?.closest('input, textarea, select, [contenteditable="true"]') || document.querySelector('dialog[open]'));
}

const SKELETON_ROWS = 6;

export function Queue({ selected, onSelect }: { selected: string | null; onSelect(code: string): void }) {
  const { cases, unreadable, loading, loadError, refresh, locale } = useAdmin();
  const s = useStrings(S);
  const viewLabel = useViewLabel();
  const view = useCaseView();
  const now = useNow();
  const [query, setQuery] = useState('');
  const [filters, setFilters] = useState<Filters>(NO_FILTERS);
  const [sort, setSort] = useState<SortKey>('urgent');
  const [groupBy, setGroupBy] = useState<GroupKey>('none');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const deferredQuery = useDeferredValue(query);
  const listRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const filterButtonRef = useRef<HTMLButtonElement>(null);
  const ids = { title: useId(), search: useId(), sort: useId(), group: useId(), view: useId(), filters: useId() };

  const inThisView = useMemo(() => cases.filter((c) => inView(c, view)), [cases, view]);
  const counts = useMemo(() => viewCounts(cases), [cases]);
  const options = useMemo(() => filterOptions(inThisView), [inThisView]);
  // Drop selections that no longer exist here (a group renamed, the last case of a kind moved to another view).
  const effective = useMemo<Filters>(() => {
    const keep = (chosen: readonly string[], opts: FilterOption[]) => chosen.filter((k) => opts.some((o) => o.key === k));
    return { kinds: keep(filters.kinds, options.kinds), groups: keep(filters.groups, options.groups), urgentOnly: filters.urgentOnly };
  }, [filters, options]);
  const activeCount = activeFilterCount(effective);
  const visible = useMemo(
    () => sortCases(applyFilters(inThisView, effective, deferredQuery), sort),
    [inThisView, effective, deferredQuery, sort],
  );
  const groups = useMemo(() => groupCases(visible, cases, groupBy), [visible, cases, groupBy]);
  // Reading order of the rows on screen (a case under two team groups counts once), for j/k.
  const order = useMemo(() => [...new Set(groups.flatMap((g) => g.items.map((c) => c.code)))], [groups]);
  const tabStopCode = selected && order.includes(selected) ? selected : order[0];
  const statusView = view !== 'all' && view !== 'urgent';

  useEffect(() => {
    if (!selected) return;
    listRef.current?.querySelector(`[data-code="${CSS.escape(selected)}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [selected, groupBy, view]);

  const go = (code: string, focus: boolean) => {
    if (code === selected || !confirmLeave(locale)) return;
    onSelect(code);
    if (focus) requestAnimationFrame(() => listRef.current?.querySelector<HTMLButtonElement>(`button.row[data-code="${CSS.escape(code)}"]`)?.focus());
  };
  const goRef = useRef(go);
  goRef.current = go;
  const orderRef = useRef(order);
  orderRef.current = order;
  const selectedRef = useRef(selected);
  selectedRef.current = selected;

  // j / k move through the list from anywhere on the page; / jumps to the search field.
  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || e.defaultPrevented || typing(e.target)) return;
      if (e.key === '/') {
        e.preventDefault();
        searchRef.current?.focus();
        searchRef.current?.select();
        return;
      }
      if (e.key !== 'j' && e.key !== 'k') return;
      const list = orderRef.current;
      if (list.length === 0) return;
      e.preventDefault();
      const index = selectedRef.current ? list.indexOf(selectedRef.current) : -1;
      const next = index === -1 ? 0 : e.key === 'j' ? Math.min(list.length - 1, index + 1) : Math.max(0, index - 1);
      const inList = Boolean(listRef.current?.contains(document.activeElement));
      goRef.current(list[next]!, inList);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  const clearAll = () => {
    setFilters(NO_FILTERS);
    setQuery('');
  };

  const onListKey = (event: KeyboardEvent<HTMLDivElement>) => {
    const target = event.target as HTMLElement;
    if (!target.classList.contains('row')) return;
    const rows = [...(listRef.current?.querySelectorAll<HTMLButtonElement>('button.row') ?? [])];
    const index = rows.indexOf(target as HTMLButtonElement);
    let next: number;
    if (event.key === 'ArrowDown') next = Math.min(rows.length - 1, index + 1);
    else if (event.key === 'ArrowUp') next = Math.max(0, index - 1);
    else if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = rows.length - 1;
    else return;
    event.preventDefault();
    const row = rows[next];
    const code = row?.dataset.code;
    if (!row || row === target || !code) return;
    if (code !== selected && !confirmLeave(locale)) return;
    row.focus();
    onSelect(code);
  };

  const placeFilters = (event: ToggleEvent<HTMLDivElement>) => {
    const open = event.newState === 'open';
    setFiltersOpen(open);
    const button = filterButtonRef.current;
    if (!open || !button) return;
    const rect = button.getBoundingClientRect();
    event.currentTarget.style.top = `${rect.bottom + 6}px`;
    event.currentTarget.style.left = `${rect.left}px`;
  };

  // Roving tab stop: Tab enters the list once, at the selected case; arrows move within it.
  let tabStopPlaced = false;
  const tabStop = (item: OpenedCase) => {
    if (tabStopPlaced || item.code !== tabStopCode) return -1;
    tabStopPlaced = true;
    return 0;
  };

  const viewName = viewLabel(view);
  const total = inThisView.length;

  return (
    <aside className="queue" aria-labelledby={ids.title}>
      <header className="queue-head">
        <div className="queue-head-row">
          <h2 className="queue-title" id={ids.title} data-filtered={visible.length !== total || undefined}>
            <span className="queue-title-name">{viewName}</span>
            <span className="queue-count num" aria-hidden="true">
              {s.shown(visible.length, total)}
            </span>
            <span className="sr-only">: {s.shownLabel(visible.length, total)}</span>
          </h2>
          <label className="sr-only" htmlFor={ids.view}>
            {s.view}
          </label>
          <select id={ids.view} className="queue-view-pick" value={view} onChange={(e) => caseView.set(e.target.value as CaseView)}>
            {SIDEBAR_VIEWS.map((v) => (
              <option key={v} value={v}>
                {viewLabel(v)} ({counts[v]})
              </option>
            ))}
          </select>
          <button type="button" className="queue-refresh" onClick={() => void refresh()} disabled={loading} aria-busy={loading} title={s.refresh}>
            <Icon name="refresh" small label={loading ? s.refreshing : s.refresh} />
          </button>
        </div>

        <div className="queue-search">
          <label htmlFor={ids.search} className="sr-only">
            {s.search}
          </label>
          <Icon name="search" small />
          <input
            ref={searchRef}
            id={ids.search}
            type="search"
            className="queue-search-input"
            placeholder={s.searchPlaceholder}
            value={query}
            aria-keyshortcuts="/"
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                e.preventDefault();
                if (query) setQuery('');
                else e.currentTarget.blur();
              } else if (e.key === 'ArrowDown' || e.key === 'Enter') {
                const stop = listRef.current?.querySelector<HTMLButtonElement>('button.row[tabindex="0"]');
                if (stop) {
                  e.preventDefault();
                  stop.focus();
                }
              }
            }}
            autoComplete="off"
            spellCheck={false}
          />
          {query ? null : (
            <kbd className="queue-kbd" title={s.searchKey}>
              /
            </kbd>
          )}
        </div>

        <div className="queue-controls">
          <button
            ref={filterButtonRef}
            type="button"
            className="queue-tool"
            popoverTarget={ids.filters}
            aria-expanded={filtersOpen}
            aria-controls={ids.filters}
            data-active={activeCount > 0 || groupBy !== 'none' || undefined}
          >
            <Icon name="layers" small />
            {s.filters}
            {activeCount > 0 ? (
              <span className="queue-badge num" aria-label={s.filtersCount(activeCount)}>
                {activeCount}
              </span>
            ) : null}
          </button>
          <label className="queue-select">
            <span className="sr-only" id={ids.sort}>
              {s.sort}
            </span>
            <select value={sort} onChange={(e) => setSort(e.target.value as SortKey)} aria-labelledby={ids.sort}>
              {(Object.keys(s.sorts) as SortKey[]).map((key) => (
                <option key={key} value={key}>
                  {s.sorts[key]}
                </option>
              ))}
            </select>
          </label>
        </div>

        {activeCount > 0 || query ? (
          <p className="queue-active">
            <span>{activeCount > 0 ? s.filtersCount(activeCount) : s.shownLabel(visible.length, total)}</span>
            <button type="button" className="queue-link" onClick={clearAll}>
              {activeCount > 0 ? s.clearAll : s.clearSearch}
            </button>
          </p>
        ) : null}
      </header>

      <div id={ids.filters} popover="auto" className="queue-popover" onToggle={placeFilters} aria-label={s.filters}>
        <ChipGroup
          legend={s.kindFilter}
          options={options.kinds}
          chosen={effective.kinds}
          locale={locale}
          onToggle={(key) => setFilters((f) => ({ ...f, kinds: toggle(f.kinds, key) }))}
        />
        {options.groups.length > 0 ? (
          <ChipGroup
            legend={s.groupFilter}
            options={options.groups}
            chosen={effective.groups}
            locale={locale}
            onToggle={(key) => setFilters((f) => ({ ...f, groups: toggle(f.groups, key) }))}
          />
        ) : null}
        {view === 'urgent' ? null : (
          <label className="queue-urgent-toggle">
            <input type="checkbox" checked={filters.urgentOnly} onChange={(e) => setFilters((f) => ({ ...f, urgentOnly: e.target.checked }))} />
            <Icon name="flag" small />
            {s.urgentOnly}
          </label>
        )}
        <fieldset className="queue-fieldset">
          <legend className="caps">{s.group}</legend>
          <div className="queue-chips">
            {(Object.keys(s.groups) as GroupKey[]).map((key) => (
              <label key={key} className="queue-chip" data-checked={groupBy === key}>
                <input type="radio" className="sr-only" name={ids.group} checked={groupBy === key} onChange={() => setGroupBy(key)} />
                {groupBy === key ? <Icon name="check" small /> : null}
                <span>{s.groups[key]}</span>
              </label>
            ))}
          </div>
        </fieldset>
        {activeCount > 0 ? (
          <button type="button" className="queue-link queue-popover-clear" onClick={() => setFilters(NO_FILTERS)}>
            {s.clearAll}
          </button>
        ) : null}
      </div>

      {loadError ? (
        <div className="queue-error" role="alert">
          <Icon name="alert" small />
          <p>{s.loadErrors[loadError] ?? s.loadErrors.unreachable}</p>
          <button type="button" className="queue-link" onClick={() => void refresh()} disabled={loading}>
            {s.refresh}
          </button>
        </div>
      ) : null}

      <div className="queue-scroll" ref={listRef} onKeyDown={onListKey}>
        {cases.length === 0 ? (
          loading ? (
            <div className="queue-loading" role="status">
              <span className="sr-only">{s.loading}</span>
              {Array.from({ length: SKELETON_ROWS }, (_, i) => (
                <span key={i} className="queue-skeleton" aria-hidden="true">
                  <span />
                  <span />
                </span>
              ))}
            </div>
          ) : (
            <Empty icon="inbox" title={s.emptyTitle} body={s.emptyBody} action={{ icon: 'refresh', label: s.refresh, run: () => void refresh() }} />
          )
        ) : total === 0 ? (
          <Empty
            icon={view === 'urgent' ? 'flag' : 'inbox'}
            title={s.emptyViewTitle(viewName)}
            body={s.emptyViewBody}
            action={{ icon: 'arrow', label: s.showAll, run: () => caseView.set('all') }}
          />
        ) : visible.length === 0 ? (
          <Empty icon="search" title={s.noMatchTitle} body={s.noMatchBody} action={{ icon: 'close', label: activeCount > 0 ? s.clearAll : s.clearSearch, run: clearAll }} />
        ) : (
          <>
            {groupBy === 'related' ? <p className="queue-hint">{s.relatedHint}</p> : null}
            {groups.map((group) => (
              <section key={group.key} className="queue-group" aria-label={groupBy === 'none' ? undefined : tr(group.label, locale)}>
                {groupBy === 'none' ? null : (
                  <h3 className="queue-group-head">
                    {group.reason ? <Icon name={REASON_ICON[group.reason.kind]} small /> : null}
                    <span className="queue-group-label">{tr(group.label, locale)}</span>
                    <span className="queue-group-count num">{group.items.length}</span>
                  </h3>
                )}
                <ul className="queue-list">
                  {group.items.map((item) => (
                    <li key={item.code}>
                      <Row
                        item={item}
                        all={cases}
                        s={s}
                        now={now}
                        locale={locale}
                        showStatus={!statusView || groupBy === 'status'}
                        selected={item.code === selected}
                        tabIndex={tabStop(item)}
                        onSelect={(code) => go(code, false)}
                      />
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </>
        )}

        {unreadable.length > 0 ? <Unreadable items={unreadable} s={s} now={now} locale={locale} /> : null}
      </div>
    </aside>
  );
}

const REASON_ICON: Record<SimilarityReason['kind'], IconName> = {
  place: 'link',
  period: 'clock',
  institution: 'shield',
  perpetrator: 'user',
  group: 'layers',
  text: 'file',
  instrument: 'file',
};

function Empty({ icon, title, body, action }: { icon: IconName; title: string; body: string; action: { icon: IconName; label: string; run(): void } }) {
  return (
    <div className="queue-empty" role="status">
      <span className="queue-empty-icon" aria-hidden="true">
        <Icon name={icon} />
      </span>
      <h3 className="queue-empty-title">{title}</h3>
      <p>{body}</p>
      <button type="button" className="btn btn-quiet queue-empty-action" onClick={action.run}>
        <Icon name={action.icon} small />
        {action.label}
      </button>
    </div>
  );
}

function ChipGroup({
  legend,
  options,
  chosen,
  locale,
  onToggle,
}: {
  legend: string;
  options: FilterOption[];
  chosen: readonly string[];
  locale: Locale;
  onToggle(key: string): void;
}) {
  return (
    <fieldset className="queue-fieldset">
      <legend className="caps">{legend}</legend>
      <div className="queue-chips">
        {options.map((o) => (
          <label key={o.key} className="queue-chip" data-checked={chosen.includes(o.key)}>
            <input type="checkbox" className="sr-only" checked={chosen.includes(o.key)} onChange={() => onToggle(o.key)} />
            {chosen.includes(o.key) ? <Icon name="check" small /> : null}
            <span>{tr(o.label, locale)}</span>
            <span className="num queue-chip-count">{o.count}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function Row({
  item,
  all,
  s,
  now,
  locale,
  showStatus,
  selected,
  tabIndex,
  onSelect,
}: {
  item: OpenedCase;
  all: readonly OpenedCase[];
  s: Strings;
  now: number;
  locale: Locale;
  showStatus: boolean;
  selected: boolean;
  tabIndex: number;
  onSelect(code: string): void;
}) {
  const { record, testimony } = item;
  const isNew = record.status === 'received';
  const evidence = testimony.evidence.length;
  const groups = orgGroups(item, all);
  return (
    <button
      type="button"
      className="row"
      data-code={item.code}
      data-new={isNew || undefined}
      aria-current={selected ? 'true' : undefined}
      tabIndex={tabIndex}
      onClick={() => onSelect(item.code)}
    >
      <span className="row-top">
        {isNew ? (
          <span className="row-new" title={s.newCase}>
            <span className="sr-only">{s.newCase}</span>
          </span>
        ) : null}
        <span className="row-code num">{item.code}</span>
        {testimony.urgent ? (
          <span className="row-urgent" title={s.urgentLabel}>
            <Icon name="flag" small />
            {s.urgent}
          </span>
        ) : null}
        <time className="row-when num" dateTime={record.receivedAt} title={s.received(absoluteTime(record.receivedAt, locale))}>
          {relativeTime(record.receivedAt, now, locale)}
        </time>
      </span>
      <span className="row-title">{tr(kindLabel(item), locale)}</span>
      {showStatus || record.appendsTo || evidence > 0 || groups.length > 0 ? (
        <span className="row-meta">
          {showStatus ? (
            <span className="row-status" data-status={record.status}>
              {STATUS_LABEL[locale][record.status]}
            </span>
          ) : null}
          {record.appendsTo ? (
            <span className="row-tag" title={s.additionLabel(record.appendsTo)}>
              <Icon name="link" small />
              {s.addition}
              <span className="sr-only">: {s.additionLabel(record.appendsTo)}</span>
            </span>
          ) : null}
          {evidence > 0 ? (
            <span className="row-evidence" title={s.evidence(evidence)}>
              <Icon name="paperclip" small />
              <span className="num" aria-hidden="true">
                {evidence}
              </span>
              <span className="sr-only">{s.evidence(evidence)}</span>
            </span>
          ) : null}
          {groups.map(([key, name]) => (
            <span key={key} className="row-group">
              {name}
            </span>
          ))}
        </span>
      ) : null}
    </button>
  );
}

function Unreadable({ items, s, now, locale }: { items: UnreadableCase[]; s: Strings; now: number; locale: Locale }) {
  return (
    <details className="queue-unreadable">
      <summary>
        <Icon name="lock" small />
        <span>{s.unreadable(items.length)}</span>
        <Icon name="chevron" small />
      </summary>
      <p className="queue-unreadable-help">{s.unreadableHelp}</p>
      <ul>
        {items.map((u) => (
          <li key={u.code} className="queue-unreadable-item">
            <span className="row-code num">{u.code}</span>
            <time className="num" dateTime={u.record.receivedAt} title={s.received(absoluteTime(u.record.receivedAt, locale))}>
              {relativeTime(u.record.receivedAt, now, locale)}
            </time>
            <span className="queue-unreadable-reason">{s.reasons[u.reason]}</span>
          </li>
        ))}
      </ul>
    </details>
  );
}
