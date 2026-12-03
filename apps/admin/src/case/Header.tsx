import { tr } from '@legalpuente/schema';
import { Icon } from '@legalpuente/ui/Icon';
import { useEffect, useId, useState } from 'react';
import type { OpenedCase } from '../model';
import { useAdmin, useStrings } from '../store';
import { formatDateTime, groupSuggestions, withGroup } from './format';
import { CHANNEL_LABEL, S, STATUS_LABEL } from './strings';

export function CaseHeader({ item, onOpenDraft }: { item: OpenedCase; onOpenDraft(): void }) {
  const { locale } = useAdmin();
  const s = useStrings(S);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return;
    const t = setTimeout(() => setCopied(false), 1600);
    return () => clearTimeout(t);
  }, [copied]);

  const { testimony, record, instrument, category } = item;
  return (
    <header className="case-head" id="case-sec-top">
      <div className="case-head-row">
        <div className="case-code-wrap">
          <h1 className="case-code carbon num">{item.code}</h1>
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
        </div>
        <button type="button" className="btn btn-line" onClick={onOpenDraft}>
          <Icon name="layers" small />
          {s.draft}
        </button>
      </div>
      <p className="case-title">{category ? tr(category.label, locale) : tr(instrument.title, locale)}</p>
      <p className="case-instrument ink-2">
        {tr(instrument.title, locale)} <span className="num">· v{testimony.instrumentVersion}</span>
      </p>
      {testimony.urgent ? (
        <p className="case-urgent">
          <Icon name="alert" small />
          {s.urgent}
        </p>
      ) : null}
      <dl className="case-facts">
        <div>
          <dt className="caps ink-2">{s.received}</dt>
          <dd className="num carbon">{formatDateTime(record.receivedAt, locale)}</dd>
        </div>
        <div>
          <dt className="caps ink-2">{s.status}</dt>
          <dd>
            <span className="case-status" data-status={record.status}>
              {STATUS_LABEL[locale][record.status]}
            </span>
          </dd>
        </div>
        <div>
          <dt className="caps ink-2">{s.contact}</dt>
          <dd>
            {testimony.contactChannels.length ? (
              testimony.contactChannels.map((c) => CHANNEL_LABEL[locale][c]).join(' · ')
            ) : (
              <span className="case-muted">{s.noContact}</span>
            )}
          </dd>
        </div>
      </dl>
      <GroupsEditor item={item} />
    </header>
  );
}

function GroupsEditor({ item }: { item: OpenedCase }) {
  const { cases, saveWork } = useAdmin();
  const s = useStrings(S);
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const listId = useId();
  const inputId = useId();
  const groups = item.work.groups;
  const suggestions = groupSuggestions(cases, groups);

  const save = async (next: string[]) => {
    setBusy(true);
    setError(false);
    try {
      await saveWork(item.code, { ...item.work, groups: next });
      setName('');
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="case-groups">
      <span className="caps ink-2">{s.groups}</span>
      <ul className="case-chips">
        {groups.length === 0 ? <li className="case-muted">{s.noGroups}</li> : null}
        {groups.map((g) => (
          <li key={g} className="chip case-group-chip">
            {g}
            <button type="button" disabled={busy} onClick={() => save(groups.filter((x) => x !== g))}>
              <Icon name="close" small label={s.removeGroup(g)} />
            </button>
          </li>
        ))}
      </ul>
      <form
        className="case-group-add"
        onSubmit={(e) => {
          e.preventDefault();
          const next = withGroup(item.work, name).groups;
          if (next !== groups) void save(next);
        }}
      >
        <label htmlFor={inputId} className="sr-only">
          {s.groupPlaceholder}
        </label>
        <input
          id={inputId}
          className="field case-group-input"
          list={listId}
          maxLength={120}
          placeholder={s.groupPlaceholder}
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <datalist id={listId}>
          {suggestions.map((g) => (
            <option key={g} value={g} />
          ))}
        </datalist>
        <button type="submit" className="btn btn-quiet" disabled={busy || !name.trim()}>
          <Icon name="plus" small />
          {busy ? s.saving : s.addGroup}
        </button>
      </form>
      {error ? (
        <p className="case-error" role="alert">
          {s.error}
        </p>
      ) : null}
    </div>
  );
}
