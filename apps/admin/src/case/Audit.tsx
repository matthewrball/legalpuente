import type { AuditEntry } from '@legalpuente/schema';
import { useState } from 'react';
import { useAdmin, useStrings } from '../store';
import { formatDateTime } from './format';
import { AUDIT_LABEL, S } from './strings';

type State = { phase: 'idle' | 'loading' | 'error' } | { phase: 'ready'; entries: AuditEntry[] };

export function AuditPanel({ code }: { code: string }) {
  const { locale, audit } = useAdmin();
  const s = useStrings(S);
  const [state, setState] = useState<State>({ phase: 'idle' });

  const load = () => {
    setState({ phase: 'loading' });
    audit(code).then(
      (entries) => setState({ phase: 'ready', entries: [...entries].sort((a, b) => b.at.localeCompare(a.at)) }),
      () => setState({ phase: 'error' }),
    );
  };

  return (
    <section className="case-block" aria-labelledby="case-audit" id="case-sec-audit">
      <details
        className="case-audit"
        onToggle={(e) => {
          if (e.currentTarget.open && state.phase !== 'loading') load();
        }}
      >
        <summary>
          <h2 id="case-audit" className="case-h2">
            {s.audit}
          </h2>
        </summary>
        {state.phase === 'loading' ? <p className="case-muted">{s.auditLoading}</p> : null}
        {state.phase === 'error' ? (
          <p className="case-error" role="alert">
            {s.auditError}
          </p>
        ) : null}
        {state.phase === 'ready' && state.entries.length === 0 ? <p className="case-muted">{s.auditEmpty}</p> : null}
        {state.phase === 'ready' && state.entries.length ? (
          <table className="case-table">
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
                  <td className="num carbon">{formatDateTime(e.at, locale)}</td>
                  <td>{e.actor}</td>
                  <td>{AUDIT_LABEL[locale][e.action]}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : null}
      </details>
    </section>
  );
}
