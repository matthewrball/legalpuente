import { tr, type CaseStatusValue, type Locale } from '@legalpuente/schema';
import { Icon, type IconName } from '@legalpuente/ui/Icon';
import { useDeferredValue, useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { STATUS_LABEL } from '../case/strings';
import type { OpenedCase, UnreadableCase } from '../model';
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
import './queue.css';

const S = {
  es: {
    title: 'Casos',
    shown: (n: number, total: number) => (n === total ? `${total}` : `${n} de ${total}`),
    shownLabel: (n: number, total: number) => (n === total ? `${total} casos` : `${n} de ${total} casos`),
    refresh: 'Actualizar',
    refreshing: 'Actualizando…',
    loadErrors: {
      unauthenticated: 'Su sesión venció. Recargue la página para volver a entrar.',
      unreachable: 'No se pudieron cargar los casos. Revise la conexión y pulse Actualizar.',
    } as Record<string, string>,
    search: 'Buscar casos',
    searchPlaceholder: 'Código o cualquier palabra del relato',
    filters: 'Filtros',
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
    statusFilter: 'Estado',
    kindFilter: 'Tipo de caso',
    groupFilter: 'Grupo del equipo',
    urgentOnly: 'Solo urgentes',
    urgent: 'Urgente',
    urgentLabel: 'Urgente: dice que su vida o seguridad corre peligro ahora',
    newCase: 'Nuevo, sin revisar',
    evidence: (n: number) => (n === 1 ? '1 prueba' : `${n} pruebas`),
    received: (when: string) => `Recibido ${when}`,
    relatedHint: 'Agrupados por lugar, período, responsables y parecido del relato.',
    emptyTitle: 'Todavía no hay casos',
    emptyBody:
      'Los relatos que lleguen desde la app aparecerán aquí, ya abiertos con su llave. Pulse Actualizar para buscar envíos nuevos.',
    loading: 'Abriendo los casos…',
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
    title: 'Cases',
    shown: (n: number, total: number) => (n === total ? `${total}` : `${n} of ${total}`),
    shownLabel: (n: number, total: number) => (n === total ? `${total} cases` : `${n} of ${total} cases`),
    refresh: 'Refresh',
    refreshing: 'Refreshing…',
    loadErrors: {
      unauthenticated: 'Your session expired. Reload the page to sign in again.',
      unreachable: 'Could not load the cases. Check your connection and press Refresh.',
    } as Record<string, string>,
    search: 'Search cases',
    searchPlaceholder: 'Code or any word from the account',
    filters: 'Filters',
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
    statusFilter: 'Status',
    kindFilter: 'Case type',
    groupFilter: 'Team group',
    urgentOnly: 'Urgent only',
    urgent: 'Urgent',
    urgentLabel: 'Urgent: says their life or safety is in danger right now',
    newCase: 'New, not reviewed',
    evidence: (n: number) => (n === 1 ? '1 file' : `${n} files`),
    received: (when: string) => `Received ${when}`,
    relatedHint: 'Grouped by place, period, perpetrators and similar accounts.',
    emptyTitle: 'No cases yet',
    emptyBody:
      'Accounts sent from the app will appear here, already opened with your key. Press Refresh to check for new submissions.',
    loading: 'Opening the cases…',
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

export function Queue({ selected, onSelect }: { selected: string | null; onSelect(code: string): void }) {
  const { cases, unreadable, loading, loadError, refresh, locale } = useAdmin();
  const s = useStrings(S);
  const now = useNow();
  const [query, setQuery] = useState('');
  const [filters, setFilters] = useState<Filters>(NO_FILTERS);
  const [sort, setSort] = useState<SortKey>('urgent');
  const [groupBy, setGroupBy] = useState<GroupKey>('none');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const deferredQuery = useDeferredValue(query);
  const listRef = useRef<HTMLDivElement>(null);
  const searchId = useId();
  const sortId = useId();
  const groupId = useId();
  const panelId = useId();

  const options = useMemo(() => filterOptions(cases), [cases]);
  // Drop selections that no longer exist (a group renamed, the last case of a status moved on).
  const effective = useMemo<Filters>(() => {
    const keep = <T extends string>(chosen: readonly T[], opts: FilterOption[]) => chosen.filter((k) => opts.some((o) => o.key === k));
    return {
      statuses: keep(filters.statuses, options.statuses),
      kinds: keep(filters.kinds, options.kinds),
      groups: keep(filters.groups, options.groups),
      urgentOnly: filters.urgentOnly,
    };
  }, [filters, options]);
  const activeCount = activeFilterCount(effective);
  const visible = useMemo(() => sortCases(applyFilters(cases, effective, deferredQuery), sort), [cases, effective, deferredQuery, sort]);
  const groups = useMemo(() => groupCases(visible, cases, groupBy), [visible, cases, groupBy]);
  const firstVisible = visible.find((c) => c.code === selected) ?? visible[0];

  useEffect(() => {
    if (!selected) return;
    listRef.current?.querySelector(`[data-code="${CSS.escape(selected)}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [selected, groupBy]);

  const clearAll = () => {
    setFilters(NO_FILTERS);
    setQuery('');
  };

  const onListKey = (event: KeyboardEvent<HTMLDivElement>) => {
    const target = event.target as HTMLElement;
    if (!target.classList.contains('stub')) return;
    const stubs = [...(listRef.current?.querySelectorAll<HTMLButtonElement>('button.stub') ?? [])];
    const index = stubs.indexOf(target as HTMLButtonElement);
    let next: number;
    if (event.key === 'ArrowDown') next = Math.min(stubs.length - 1, index + 1);
    else if (event.key === 'ArrowUp') next = Math.max(0, index - 1);
    else if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = stubs.length - 1;
    else return;
    event.preventDefault();
    const button = stubs[next];
    if (!button || button === target) return;
    button.focus();
    const code = button.dataset.code;
    if (code) onSelect(code);
  };

  // Roving tab stop: Tab enters the list once, at the selected case; arrows move within it.
  let tabStopPlaced = false;
  const tabStop = (item: OpenedCase) => {
    if (tabStopPlaced || item !== firstVisible) return -1;
    tabStopPlaced = true;
    return 0;
  };

  return (
    <aside className="queue" aria-labelledby={`${panelId}-title`}>
      <header className="queue-head">
        <h2 className="queue-title" id={`${panelId}-title`}>
          {s.title}{' '}
          <span className="queue-count num" aria-hidden="true">
            {s.shown(visible.length, cases.length)}
          </span>
          <span className="sr-only">{s.shownLabel(visible.length, cases.length)}</span>
        </h2>
        <button type="button" className="queue-refresh" onClick={() => void refresh()} disabled={loading} aria-busy={loading}>
          <Icon name="refresh" small />
          <span>{loading ? s.refreshing : s.refresh}</span>
        </button>
      </header>

      {loadError ? (
        <p className="queue-error" role="alert">
          <Icon name="alert" small />
          {s.loadErrors[loadError] ?? s.loadErrors.unreachable}
        </p>
      ) : null}

      <div className="queue-tools">
        <div className="queue-search">
          <label htmlFor={searchId} className="sr-only">
            {s.search}
          </label>
          <Icon name="search" small />
          <input
            id={searchId}
            type="search"
            className="queue-search-input"
            placeholder={s.searchPlaceholder}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape' && query) {
                e.preventDefault();
                setQuery('');
              } else if (e.key === 'ArrowDown') {
                const stop = listRef.current?.querySelector<HTMLButtonElement>('button.stub[tabindex="0"]');
                if (stop) {
                  e.preventDefault();
                  stop.focus();
                }
              }
            }}
            autoComplete="off"
            spellCheck={false}
          />
        </div>
        <div className="queue-controls">
          <button
            type="button"
            className="queue-filter-toggle"
            aria-expanded={filtersOpen}
            aria-controls={`${panelId}-filters`}
            onClick={() => setFiltersOpen((open) => !open)}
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
            <span className="sr-only" id={sortId}>
              {s.sort}
            </span>
            <select value={sort} onChange={(e) => setSort(e.target.value as SortKey)} aria-labelledby={sortId}>
              {(Object.keys(s.sorts) as SortKey[]).map((key) => (
                <option key={key} value={key}>
                  {s.sorts[key]}
                </option>
              ))}
            </select>
          </label>
          <label className="queue-select">
            <span className="sr-only" id={groupId}>
              {s.group}
            </span>
            <select value={groupBy} onChange={(e) => setGroupBy(e.target.value as GroupKey)} aria-labelledby={groupId}>
              {(Object.keys(s.groups) as GroupKey[]).map((key) => (
                <option key={key} value={key}>
                  {s.groups[key]}
                </option>
              ))}
            </select>
          </label>
        </div>
        {activeCount > 0 || query ? (
          <p className="queue-active">
            <span>{activeCount > 0 ? s.filtersCount(activeCount) : null}</span>
            <button type="button" className="queue-link" onClick={clearAll}>
              {activeCount > 0 ? s.clearAll : s.clearSearch}
            </button>
          </p>
        ) : null}
      </div>

      <div className="queue-scroll" ref={listRef} onKeyDown={onListKey}>
        <div id={`${panelId}-filters`} className="queue-filters" hidden={!filtersOpen}>
          <ChipGroup
            legend={s.statusFilter}
            options={options.statuses}
            chosen={effective.statuses}
            locale={locale}
            onToggle={(key) => setFilters((f) => ({ ...f, statuses: toggle(f.statuses, key as CaseStatusValue) }))}
          />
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
          <label className="queue-urgent-toggle">
            <input
              type="checkbox"
              checked={filters.urgentOnly}
              onChange={(e) => setFilters((f) => ({ ...f, urgentOnly: e.target.checked }))}
            />
            <Icon name="alert" small />
            {s.urgentOnly}
          </label>
        </div>

        {cases.length === 0 ? (
          <div className="queue-empty" role="status">
            {loading ? (
              <p>{s.loading}</p>
            ) : (
              <>
                <h3 className="queue-empty-title">{s.emptyTitle}</h3>
                <p>{s.emptyBody}</p>
                <button type="button" className="btn btn-ghost queue-empty-action" onClick={() => void refresh()}>
                  <Icon name="refresh" small />
                  {s.refresh}
                </button>
              </>
            )}
          </div>
        ) : visible.length === 0 ? (
          <div className="queue-empty" role="status">
            <h3 className="queue-empty-title">{s.noMatchTitle}</h3>
            <p>{s.noMatchBody}</p>
            <button type="button" className="btn btn-ghost queue-empty-action" onClick={clearAll}>
              <Icon name="close" small />
              {s.clearAll}
            </button>
          </div>
        ) : (
          <>
            {groupBy === 'related' ? <p className="queue-hint">{s.relatedHint}</p> : null}
            {groups.map((group) => (
              <section key={group.key} className="queue-group">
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
                      <Stub
                        item={item}
                        all={cases}
                        s={s}
                        now={now}
                        locale={locale}
                        selected={item.code === selected}
                        tabIndex={tabStop(item)}
                        onSelect={onSelect}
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

function Stub({
  item,
  all,
  s,
  now,
  locale,
  selected,
  tabIndex,
  onSelect,
}: {
  item: OpenedCase;
  all: readonly OpenedCase[];
  s: Strings;
  now: number;
  locale: Locale;
  selected: boolean;
  tabIndex: number;
  onSelect(code: string): void;
}) {
  const { record, testimony } = item;
  const isNew = record.status === 'received';
  const evidence = testimony.evidence.length;
  const absolute = absoluteTime(record.receivedAt, locale);
  return (
    <button
      type="button"
      className="stub"
      data-code={item.code}
      data-new={isNew}
      data-urgent={testimony.urgent}
      aria-current={selected ? 'true' : undefined}
      tabIndex={tabIndex}
      onClick={() => onSelect(item.code)}
    >
      <span className="stub-top">
        <span className="stub-code num">
          {isNew ? (
            <span className="stub-new" title={s.newCase}>
              <span className="sr-only">{s.newCase}</span>
            </span>
          ) : null}
          {item.code}
        </span>
        <time className="stub-when num" dateTime={record.receivedAt} title={s.received(absolute)}>
          {relativeTime(record.receivedAt, now, locale)}
        </time>
      </span>
      <span className="stub-title">{tr(kindLabel(item), locale)}</span>
      <span className="stub-meta">
        {testimony.urgent ? (
          <span className="stub-urgent" title={s.urgentLabel}>
            <Icon name="alert" small />
            {s.urgent}
          </span>
        ) : null}
        <span className="chip stub-status">{STATUS_LABEL[locale][record.status]}</span>
        {evidence > 0 ? (
          <span className="stub-evidence" title={s.evidence(evidence)}>
            <Icon name="paperclip" small />
            <span className="num" aria-hidden="true">
              {evidence}
            </span>
            <span className="sr-only">{s.evidence(evidence)}</span>
          </span>
        ) : null}
        {orgGroups(item, all).map(([key, name]) => (
          <span key={key} className="stub-group">
            {name}
          </span>
        ))}
      </span>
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
            <span className="stub-code num">{u.code}</span>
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
