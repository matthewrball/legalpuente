import { CASE_STATUSES, type CaseStatusValue } from '@legalpuente/schema';
import { Icon } from '@legalpuente/ui/Icon';
import { useId, useState } from 'react';
import type { OpenedCase } from '../model';
import { useAdmin, useStrings } from '../store';
import { formatDateTime } from './format';
import { S, STATUS_LABEL } from './strings';

/** Status as a stamp on the stub, and the internal workflow control to change it. */
export function StatusBlock({ item }: { item: OpenedCase }) {
  const { locale, setStatus } = useAdmin();
  const s = useStrings(S);
  const [next, setNext] = useState<CaseStatusValue>(item.record.status);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const selectId = useId();
  const changed = next !== item.record.status;

  const apply = async () => {
    setBusy(true);
    setError(false);
    try {
      await setStatus(item.code, next);
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="rail-stack">
      <p className="rail-status">
        <span className="case-stamp" data-status={item.record.status}>
          {STATUS_LABEL[locale][item.record.status]}
        </span>
        <span className="rail-since num">{s.statusSince(formatDateTime(item.record.statusUpdatedAt, locale))}</span>
      </p>
      <form
        className="rail-status-change"
        onSubmit={(e) => {
          e.preventDefault();
          if (changed) void apply();
        }}
      >
        <label htmlFor={selectId} className="sr-only">
          {s.changeStatus}
        </label>
        <select
          id={selectId}
          className="case-select"
          value={next}
          onChange={(e) => {
            setNext(e.target.value as CaseStatusValue);
            setError(false);
          }}
          disabled={busy}
        >
          {CASE_STATUSES.map((st) => (
            <option key={st} value={st}>
              {STATUS_LABEL[locale][st]}
            </option>
          ))}
        </select>
        {changed ? (
          <>
            <button type="submit" className="btn btn-line case-btn-sm" disabled={busy} aria-busy={busy}>
              {busy ? s.saving : s.apply}
            </button>
            <button type="button" className="case-icon-btn" onClick={() => setNext(item.record.status)} disabled={busy}>
              <Icon name="close" small label={s.cancel} />
            </button>
          </>
        ) : null}
      </form>
      {changed ? <p className="rail-hint">{s.statusInternal}</p> : null}
      {error ? (
        <p className="case-error" role="alert">
          <Icon name="alert" small />
          {s.statusError}
        </p>
      ) : null}
    </div>
  );
}

type Mode = null | 'approve' | 'reject';

/** Aprobar para informe / Rechazar: the reason is signed into the case notes, then the status changes. */
export function DecisionBlock({
  item,
  appendNote,
}: {
  item: OpenedCase;
  /** Appends a dated, signed line to the case notes and saves the work. */
  appendNote(label: string, text: string): Promise<void>;
}) {
  const { setStatus } = useAdmin();
  const s = useStrings(S);
  const [mode, setMode] = useState<Mode>(null);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const reasonId = useId();

  const open = (m: Mode) => {
    setMode(m);
    setReason('');
    setError(null);
  };

  const submit = async () => {
    if (!mode) return;
    if (!reason.trim()) {
      setError(s.reasonRequired);
      return;
    }
    const target: CaseStatusValue = mode === 'approve' ? 'accepted' : 'closed';
    setBusy(true);
    setError(null);
    try {
      await appendNote(mode === 'approve' ? s.approvedNote : s.rejectedNote, reason);
      await setStatus(item.code, target);
      setMode(null);
    } catch {
      setError(s.error);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="rail-stack">
      <div className="rail-decide">
        <button
          type="button"
          className="btn case-btn-sm case-approve"
          aria-expanded={mode === 'approve'}
          onClick={() => open(mode === 'approve' ? null : 'approve')}
        >
          <Icon name="check" small />
          {s.approve}
        </button>
        <button
          type="button"
          className="btn btn-quiet case-btn-sm case-reject"
          aria-expanded={mode === 'reject'}
          onClick={() => open(mode === 'reject' ? null : 'reject')}
        >
          <Icon name="close" small />
          {s.reject}
        </button>
      </div>
      {mode ? (
        <form
          className="rail-form"
          data-mode={mode}
          aria-label={mode === 'approve' ? s.approveTitle : s.rejectTitle}
          onSubmit={(e) => {
            e.preventDefault();
            void submit();
          }}
          onKeyDown={(e) => {
            if (e.key === 'Escape' && !busy) {
              e.stopPropagation();
              setMode(null);
            }
          }}
        >
          <p className="rail-form-title">{mode === 'approve' ? s.approveTitle : s.rejectTitle}</p>
          <label className="rail-label" htmlFor={reasonId}>
            {s.reason}
          </label>
          <textarea
            id={reasonId}
            className="field case-textarea"
            rows={3}
            value={reason}
            aria-invalid={error === s.reasonRequired || undefined}
            onChange={(e) => setReason(e.target.value)}
            autoFocus
          />
          {error ? (
            <p className="case-error" role="alert">
              <Icon name="alert" small />
              {error}
            </p>
          ) : null}
          <div className="rail-actions">
            <button type="submit" className="btn case-btn-sm case-btn-strong" data-tone={mode} disabled={busy} aria-busy={busy}>
              {busy ? s.saving : mode === 'approve' ? s.confirmApprove : s.confirmReject}
            </button>
            <button type="button" className="btn btn-quiet case-btn-sm" onClick={() => setMode(null)} disabled={busy}>
              {s.cancel}
            </button>
          </div>
        </form>
      ) : null}
    </div>
  );
}
