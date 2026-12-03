import { CASE_STATUSES, type CaseStatusValue } from '@legalpuente/schema';
import { Icon } from '@legalpuente/ui/Icon';
import { useId, useState } from 'react';
import type { OpenedCase } from '../model';
import { useAdmin, useStrings } from '../store';
import { formatDateTime } from './format';
import { S, STATUS_LABEL } from './strings';

type Mode = null | 'approve' | 'reject' | 'status';

interface Props {
  item: OpenedCase;
  /** Appends a dated, signed line to the case notes and saves the work. */
  appendNote(label: string, text: string): Promise<void>;
}

export function DecisionPanel({ item, appendNote }: Props) {
  const { locale, setStatus } = useAdmin();
  const s = useStrings(S);
  const [mode, setMode] = useState<Mode>(null);
  const [reason, setReason] = useState('');
  const [message, setMessage] = useState('');
  const [next, setNext] = useState<CaseStatusValue>(item.record.status);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const ids = { reason: useId(), message: useId(), warn: useId(), status: useId() };

  const open = (m: Mode) => {
    setMode(m);
    setReason('');
    setMessage('');
    setError(null);
    setNext(item.record.status);
  };

  const submit = async () => {
    if (mode === null) return;
    if ((mode === 'approve' || mode === 'reject') && !reason.trim()) {
      setError(s.reasonRequired);
      return;
    }
    const target: CaseStatusValue = mode === 'approve' ? 'accepted' : mode === 'reject' ? 'closed' : next;
    if (mode === 'status' && target === item.record.status && !message.trim()) {
      setError(s.sameStatus);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      if (mode !== 'status') await appendNote(mode === 'approve' ? s.approvedNote : s.rejectedNote, reason);
      await setStatus(item.code, target, message);
      setMode(null);
    } catch {
      setError(s.error);
    } finally {
      setBusy(false);
    }
  };

  const decisive = mode === 'approve' || mode === 'reject';
  const title = mode === 'approve' ? s.approveTitle : mode === 'reject' ? s.rejectTitle : s.changeStatus;
  const go =
    mode === 'approve'
      ? s.confirmApprove
      : mode === 'reject'
        ? s.confirmReject
        : next === item.record.status
          ? s.sendMessage
          : s.apply;

  return (
    <section className="case-block" aria-labelledby="case-decision" id="case-sec-decision">
      <h2 id="case-decision" className="sr-only">
        {s.decision}
      </h2>
      <div className="case-decision-bar">
        <button type="button" className="btn btn-line case-approve" aria-expanded={mode === 'approve'} onClick={() => open(mode === 'approve' ? null : 'approve')}>
          <Icon name="check" small />
          {s.approve}
        </button>
        <button type="button" className="btn btn-quiet" aria-expanded={mode === 'reject'} onClick={() => open(mode === 'reject' ? null : 'reject')}>
          <Icon name="close" small />
          {s.reject}
        </button>
        <button type="button" className="btn btn-quiet case-push" aria-expanded={mode === 'status'} onClick={() => open(mode === 'status' ? null : 'status')}>
          <Icon name="send" small />
          {s.changeStatus}
        </button>
      </div>

      {mode ? (
        <form
          className="case-composer"
          aria-label={title}
          onSubmit={(e) => {
            e.preventDefault();
            void submit();
          }}
        >
          <p className="case-composer-title">{title}</p>
          {decisive ? (
            <div>
              <label className="label" htmlFor={ids.reason}>
                {s.reason}
              </label>
              <textarea id={ids.reason} className="field case-textarea" rows={3} value={reason} onChange={(e) => setReason(e.target.value)} autoFocus />
            </div>
          ) : (
            <div>
              <label className="label" htmlFor={ids.status}>
                {s.newStatus}
              </label>
              <select id={ids.status} className="field case-select" value={next} onChange={(e) => setNext(e.target.value as CaseStatusValue)}>
                {CASE_STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {STATUS_LABEL[locale][st]}
                  </option>
                ))}
              </select>
            </div>
          )}
          <div>
            <label className="label" htmlFor={ids.message}>
              {s.messageOptional}
            </label>
            <textarea
              id={ids.message}
              className="field case-textarea"
              rows={3}
              maxLength={2000}
              aria-describedby={ids.warn}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
            />
            <p id={ids.warn} className="case-warn">
              <Icon name="shield" small />
              {s.messageWarning}
            </p>
          </div>
          {error ? (
            <p className="case-error" role="alert">
              {error}
            </p>
          ) : null}
          <div className="case-composer-actions">
            <button type="submit" className="btn btn-line" disabled={busy}>
              {busy ? s.saving : go}
            </button>
            <button type="button" className="btn btn-quiet" onClick={() => setMode(null)} disabled={busy}>
              {s.cancel}
            </button>
          </div>
        </form>
      ) : null}

      <div className="case-messages">
        <h3 className="caps ink-2">{s.messages}</h3>
        {item.record.messages.length === 0 ? (
          <p className="case-muted">{s.noMessages}</p>
        ) : (
          <ol>
            {[...item.record.messages].reverse().map((m, i) => (
              <li key={`${m.at}-${i}`}>
                <p className="case-message-meta">
                  <span className="num carbon">{formatDateTime(m.at, locale)}</span> · {m.author}
                </p>
                <p className="case-text">{m.body}</p>
              </li>
            ))}
          </ol>
        )}
      </div>
    </section>
  );
}
