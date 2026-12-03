import type { Answer, Answers } from '@legalpuente/schema';
import { Icon } from '@legalpuente/ui/Icon';
import { useCallback, useEffect, useId, useState } from 'react';
import type { OpenedCase } from '../model';
import { useAdmin, useStrings } from '../store';
import { AnswersPanel } from './Answers';
import { AuditPanel } from './Audit';
import { ConsentPanel } from './Consent';
import { DecisionPanel } from './Decision';
import { EvidencePanel } from './Evidence';
import { appendNote, formatDateTime } from './format';
import { CaseHeader } from './Header';
import { RelatedPanel } from './Related';
import { S } from './strings';
import './case.css';

interface Draft {
  staffAnswers: Answers;
  notes: string;
}

const NAV = ['decision', 'answers', 'consent', 'evidence', 'related', 'audit'] as const;

export function CaseView({ item, onSelect, onOpenDraft }: { item: OpenedCase; onSelect(code: string): void; onOpenDraft(): void }) {
  const { locale, session, saveWork } = useAdmin();
  const s = useStrings(S);
  const notesId = useId();
  const [draft, setDraft] = useState<Draft>(() => ({ staffAnswers: item.work.staffAnswers, notes: item.work.notes }));
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState(false);
  const email = session.state === 'ready' ? session.email : '';

  const dirty =
    draft.notes !== item.work.notes || JSON.stringify(draft.staffAnswers) !== JSON.stringify(item.work.staffAnswers);

  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  const setStaff = useCallback((id: string, answer: Answer | undefined) => {
    setDraft((d) => {
      const next = { ...d.staffAnswers };
      if (answer) next[id] = answer;
      else delete next[id];
      return { ...d, staffAnswers: next };
    });
  }, []);

  const save = async () => {
    setSaving(true);
    setSaveError(false);
    try {
      await saveWork(item.code, { ...item.work, staffAnswers: draft.staffAnswers, notes: draft.notes });
    } catch {
      setSaveError(true);
    } finally {
      setSaving(false);
    }
  };

  const addNote = async (label: string, text: string) => {
    const entry = { at: new Date(), email, label, text };
    await saveWork(item.code, { ...item.work, notes: appendNote(item.work.notes, entry) });
    setDraft((d) => ({ ...d, notes: appendNote(d.notes, entry) }));
  };

  const select = (code: string) => {
    if (code === item.code) return;
    if (dirty && !window.confirm(s.leaveUnsaved)) return;
    onSelect(code);
  };

  return (
    <article className="coupon case" aria-label={item.code}>
      <nav className="case-nav" aria-label={s.nav}>
        {NAV.map((k) => (
          <button
            key={k}
            type="button"
            onClick={() => document.getElementById(`case-sec-${k}`)?.scrollIntoView({ block: 'start' })}
          >
            {s.navItems[k]}
          </button>
        ))}
      </nav>
      <div className="case-body">
        <CaseHeader item={item} onOpenDraft={onOpenDraft} />
        <div className="perf" />
        <DecisionPanel item={item} appendNote={addNote} />
        <div className="perf" />
        <AnswersPanel
          instrument={item.instrument}
          answers={item.testimony.answers}
          staff={draft.staffAnswers}
          onStaffChange={setStaff}
        />
        <section className="case-block case-notes" aria-labelledby={`${notesId}-h`}>
          <h2 id={`${notesId}-h`} className="case-h2">
            <label htmlFor={notesId}>{s.notes}</label>
          </h2>
          <p className="help">{s.notesHelp}</p>
          <textarea
            id={notesId}
            className="field field-ruled"
            maxLength={20_000}
            value={draft.notes}
            onChange={(e) => setDraft((d) => ({ ...d, notes: e.target.value }))}
          />
        </section>
        <div className="perf" />
        <ConsentPanel item={item} />
        <div className="perf" />
        <EvidencePanel item={item} />
        <div className="perf" />
        <RelatedPanel item={item} onSelect={select} />
        <div className="perf" />
        <AuditPanel code={item.code} />
      </div>
      <div className="case-savebar" data-dirty={dirty || undefined}>
        <p className="case-save-state" role="status">
          {saveError ? (
            <span className="case-error">
              <Icon name="alert" small />
              {s.error}
            </span>
          ) : dirty ? (
            <span className="case-dirty">
              <span className="case-dot" aria-hidden="true" />
              {s.unsaved}
            </span>
          ) : item.record.workUpdatedAt && item.record.workUpdatedBy ? (
            <span className="ink-2">{s.savedBy(item.record.workUpdatedBy, formatDateTime(item.record.workUpdatedAt, locale))}</span>
          ) : (
            <span className="ink-2">{s.neverSaved}</span>
          )}
        </p>
        <button type="button" className="btn btn-line" onClick={save} disabled={!dirty || saving}>
          <Icon name={saving ? 'clock' : 'check'} small />
          {saving ? s.saving : s.save}
        </button>
      </div>
    </article>
  );
}
