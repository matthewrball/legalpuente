import { tr } from '@legalpuente/schema';
import { Icon } from '@legalpuente/ui/Icon';
import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import type { OpenedCase } from '../model';
import { useAdmin, useStrings } from '../store';
import { formatDateTime } from './format';
import { S } from './strings';

export const CASE_TABS = ['answers', 'notes', 'consent', 'evidence', 'related', 'audit'] as const;
export type CaseTab = (typeof CASE_TABS)[number];

export const tabId = (tab: CaseTab) => `case-tab-${tab}`;
export const panelId = (tab: CaseTab) => `case-panel-${tab}`;

interface Props {
  item: OpenedCase;
  tab: CaseTab;
  counts: Partial<Record<CaseTab, number>>;
  /** Tabs carrying work that is not saved yet. */
  unsaved: ReadonlySet<CaseTab>;
  onTab(tab: CaseTab): void;
  onOpenDraft(): void;
}

export function CaseHeader({ item, tab, counts, unsaved, onTab, onOpenDraft }: Props) {
  const { locale } = useAdmin();
  const s = useStrings(S);
  const [copied, setCopied] = useState(false);
  const tabsRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!copied) return;
    const t = setTimeout(() => setCopied(false), 1600);
    return () => clearTimeout(t);
  }, [copied]);

  const { testimony, record, instrument, category } = item;

  const onTabKey = (event: KeyboardEvent<HTMLDivElement>) => {
    const index = CASE_TABS.indexOf(tab);
    let next: number;
    if (event.key === 'ArrowRight') next = (index + 1) % CASE_TABS.length;
    else if (event.key === 'ArrowLeft') next = (index - 1 + CASE_TABS.length) % CASE_TABS.length;
    else if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = CASE_TABS.length - 1;
    else return;
    event.preventDefault();
    const target = CASE_TABS[next]!;
    onTab(target);
    tabsRef.current?.querySelector<HTMLButtonElement>(`#${tabId(target)}`)?.focus();
  };

  return (
    <header className="case-head">
      <div className="case-head-top">
        <div className="case-id">
          <h1 className="case-code num">{item.code}</h1>
          <button
            type="button"
            className="case-icon-btn"
            onClick={() => navigator.clipboard.writeText(item.code).then(() => setCopied(true), () => undefined)}
          >
            <Icon name={copied ? 'check' : 'copy'} small label={copied ? s.copied : s.copy} />
          </button>
          <span className="sr-only" role="status">
            {copied ? s.copied : ''}
          </span>
          {testimony.urgent ? (
            <span className="case-urgent" title={s.urgent}>
              <Icon name="flag" small />
              {s.urgentShort}
              <span className="sr-only">: {s.urgent}</span>
            </span>
          ) : null}
        </div>
        <button type="button" className="btn case-draft" onClick={onOpenDraft}>
          <Icon name="file" small />
          {s.draft}
        </button>
      </div>
      <p className="case-title">{tr(category?.label ?? instrument.title, locale)}</p>
      <p className="case-meta">
        <span>
          {tr(instrument.title, locale)} · <span className="num">{s.version(testimony.instrumentVersion)}</span>
        </span>
        <span>
          {s.received}{' '}
          <time className="num carbon" dateTime={record.receivedAt}>
            {formatDateTime(record.receivedAt, locale)}
          </time>
        </span>
      </p>
      <p className="case-ref-note">{s.referenceNote}</p>
      <div className="case-tabs" role="tablist" aria-label={s.tabs} ref={tabsRef} onKeyDown={onTabKey}>
        {CASE_TABS.map((k) => (
          <button
            key={k}
            type="button"
            role="tab"
            id={tabId(k)}
            className="case-tab"
            aria-selected={tab === k}
            aria-controls={panelId(k)}
            tabIndex={tab === k ? 0 : -1}
            onClick={() => onTab(k)}
          >
            {s.tab[k]}
            {counts[k] !== undefined ? <span className="case-tab-count num">{counts[k]}</span> : null}
            {unsaved.has(k) ? (
              <span className="case-tab-dirty" title={s.unsaved}>
                <span className="sr-only">{s.unsaved}</span>
              </span>
            ) : null}
          </button>
        ))}
      </div>
    </header>
  );
}
