/**
 * Pieces shared by the Ask and Library views: the library connection chip, connection problems, the filters
 * popover with its chips, the loading skeleton.
 */
import type { BrainFilters, BrainHealth } from '@legalpuente/schema';
import { Icon } from '@legalpuente/ui/Icon';
import { useEffect, useId, useMemo, useRef, useState, type ReactNode, type RefObject } from 'react';
import { useAdmin } from '../store';
import type { BrainError } from './brainClient';
import { useBrain } from './brainContext';
import type { LibraryStrings } from './strings';

export interface FilterValues {
  section: string;
  organization: string;
  language: '' | 'ES' | 'EN';
  yearFrom: string;
  yearTo: string;
}

export const NO_FILTERS: FilterValues = { section: '', organization: '', language: '', yearFrom: '', yearTo: '' };

export function toFilters(f: FilterValues): BrainFilters | undefined {
  const filters: BrainFilters = {};
  if (f.section) filters.sections = [f.section];
  if (f.organization) filters.organizations = [f.organization];
  if (f.language) filters.languages = [f.language];
  if (f.yearFrom) filters.yearFrom = Number(f.yearFrom);
  if (f.yearTo) filters.yearTo = Number(f.yearTo);
  return Object.keys(filters).length ? filters : undefined;
}

/** Active filters as removable chips: label and what clearing it resets. */
export function filterChips(s: LibraryStrings, values: FilterValues): { key: string; label: string; clear: Partial<FilterValues> }[] {
  const chips: { key: string; label: string; clear: Partial<FilterValues> }[] = [];
  if (values.section) chips.push({ key: 'section', label: values.section, clear: { section: '' } });
  if (values.organization) chips.push({ key: 'organization', label: values.organization, clear: { organization: '' } });
  if (values.language) chips.push({ key: 'language', label: s.languages[values.language], clear: { language: '' } });
  if (values.yearFrom || values.yearTo) {
    chips.push({ key: 'years', label: s.yearRange(values.yearFrom, values.yearTo), clear: { yearFrom: '', yearTo: '' } });
  }
  return chips;
}

/** Inputs where "/" is typing, not the search shortcut. */
export const isTyping = (el: EventTarget | null) =>
  el instanceof HTMLElement && (el.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName));

export function Skeleton() {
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

export function Popover({
  label,
  trigger,
  className,
  wrapClassName,
  children,
}: {
  label: string;
  trigger: ReactNode;
  className: string;
  wrapClassName?: string;
  children: (close: () => void) => ReactNode;
}) {
  const { open, setOpen, wrapRef, triggerRef } = usePopover();
  const id = useId();
  const close = () => {
    setOpen(false);
    triggerRef.current?.focus();
  };
  return (
    <div className={wrapClassName ? `lib-pop-wrap ${wrapClassName}` : 'lib-pop-wrap'} ref={wrapRef}>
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

/** Connection state and the library's address, compact; the address opens in a popover. `brief` drops the counts. */
export function BrainStatus({ s, brief = false }: { s: LibraryStrings; brief?: boolean }) {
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
            {brief ? null : <span>{s.chunks(fmt.format(status.health.chunks))}</span>}
            {builtAt && !brief ? <span>{s.builtAt(builtAt)}</span> : null}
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
export function BrainProblem({
  s,
  error,
  onRetry,
  compact = false,
}: {
  s: LibraryStrings;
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

/** The five library filters as a grid of selects, for a popover. */
export function FilterFields({
  s,
  health,
  values,
  onChange,
}: {
  s: LibraryStrings;
  health: BrainHealth;
  values: FilterValues;
  onChange(values: FilterValues): void;
}) {
  const base = useId();
  const years = useMemo(() => [...new Set(health.years)].sort((a, b) => a - b), [health.years]);
  const set = (patch: Partial<FilterValues>) => onChange({ ...values, ...patch });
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
  );
}

/** "Filtros" with the number of active filters, opening the five filters in a popover; the active ones as chips. */
export function Filters({
  s,
  health,
  values,
  onChange,
}: {
  s: LibraryStrings;
  health: BrainHealth;
  values: FilterValues;
  onChange(values: FilterValues): void;
}) {
  const set = (patch: Partial<FilterValues>) => onChange({ ...values, ...patch });
  const chips = filterChips(s, values);
  const count = chips.length;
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
            <FilterFields s={s} health={health} values={values} onChange={onChange} />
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
