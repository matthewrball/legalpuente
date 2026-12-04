import type { AuditEntry } from '@legalpuente/schema';
import { Icon } from '@legalpuente/ui/Icon';
import { useCallback, useEffect, useState } from 'react';
import type { OpenedCase } from '../model';
import { useAdmin, useStrings } from '../store';
import { formatDateTime } from './format';
import { AUDIT_LABEL, S } from './strings';

export type AuditState = { phase: 'loading' } | { phase: 'error' } | { phase: 'ready'; entries: AuditEntry[] };

/** The case's access log, newest first. Reloads when the case's status or saved work changes. */
export function useAuditLog(item: OpenedCase): { state: AuditState; reload(): void } {
  const { audit } = useAdmin();
  const [state, setState] = useState<AuditState>({ phase: 'loading' });
  const [attempt, setAttempt] = useState(0);
  const { statusUpdatedAt, workUpdatedAt } = item.record;

  useEffect(() => {
    let live = true;
    setState({ phase: 'loading' });
    audit(item.code).then(
      (entries) => live && setState({ phase: 'ready', entries: [...entries].sort((a, b) => b.at.localeCompare(a.at)) }),
      () => live && setState({ phase: 'error' }),
    );
    return () => {
      live = false;
    };
  }, [audit, item.code, statusUpdatedAt, workUpdatedAt, attempt]);

  return { state, reload: useCallback(() => setAttempt((n) => n + 1), []) };
}

function AuditStatus({ state, reload }: { state: AuditState; reload(): void }) {
  const s = useStrings(S);
  if (state.phase === 'loading') return <p className="case-muted" role="status">{s.auditLoading}</p>;
  if (state.phase === 'error')
    return (
      <p className="case-error" role="alert">
        <Icon name="alert" small />
        {s.auditError}
        <button type="button" className="case-link" onClick={reload}>
          {s.retry}
        </button>
      </p>
    );
  return state.entries.length === 0 ? <p className="case-muted">{s.auditEmpty}</p> : null;
}

export function AuditPanel({ state, reload }: { state: AuditState; reload(): void }) {
  const { locale } = useAdmin();
  const s = useStrings(S);
  return (
    <section className="case-panel" aria-labelledby="case-audit">
      <h2 id="case-audit" className="case-h2">
        {s.audit}
      </h2>
      <AuditStatus state={state} reload={reload} />
      {state.phase === 'ready' && state.entries.length ? (
        <table className="case-table case-audit">
          <thead>
            <tr>
              <th scope="col">{s.when}</th>
              <th scope="col">{s.who}</th>
              <th scope="col">{s.what}</th>
            </tr>
          </thead>
          <tbody>
            {state.entries.map((e, i) => (
              <tr key={`${e.at}-${i}`}>
                <td className="num carbon case-nowrap">{formatDateTime(e.at, locale)}</td>
                <td>{e.actor}</td>
                <td>{AUDIT_LABEL[locale][e.action]}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : null}
    </section>
  );
}

const RECENT = 4;

/** The last few log lines, for the stub rail. */
export function RecentActivity({ state, reload, onShowAll }: { state: AuditState; reload(): void; onShowAll(): void }) {
  const { locale } = useAdmin();
  const s = useStrings(S);
  return (
    <>
      <AuditStatus state={state} reload={reload} />
      {state.phase === 'ready' && state.entries.length ? (
        <>
          <ol className="rail-activity">
            {state.entries.slice(0, RECENT).map((e, i) => (
              <li key={`${e.at}-${i}`}>
                <span className="rail-activity-what">{AUDIT_LABEL[locale][e.action]}</span>
                <span className="rail-activity-meta">
                  <time className="num carbon" dateTime={e.at}>
                    {formatDateTime(e.at, locale)}
                  </time>{' '}
                  · {e.actor}
                </span>
              </li>
            ))}
          </ol>
          {state.entries.length > RECENT ? (
            <button type="button" className="case-link" onClick={onShowAll}>
              {s.fullLog}
            </button>
          ) : null}
        </>
      ) : null}
    </>
  );
}
