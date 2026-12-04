import type { Answer, Answers, CaseWorkPayload, EvidenceItem } from '@legalpuente/schema';
import { Icon } from '@legalpuente/ui/Icon';
import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import type { OpenedCase } from '../model';
import { similarCases } from '../similarity';
import { useAdmin, useStrings } from '../store';
import { AnswersPanel } from './Answers';
import { AuditPanel, useAuditLog } from './Audit';
import { ConsentPanel, RevealDialog, useIdentityReveal } from './Consent';
import { EvidencePanel } from './Evidence';
import { appendNote, formatDateTime } from './format';
import { confirmLeave, setCaseDirty } from './guard';
import { CaseHeader, panelId, tabId, type CaseTab } from './Header';
import { CaseRail } from './Rail';
import { RelatedPanel } from './Related';
import { S } from './strings';
import { TranscriptsContext, type TranscriptDraft } from './Transcript';
import './case.css';

interface Draft {
  staffAnswers: Answers;
  notes: string;
  /** Transcripts touched since the last save, by uploadId. */
  transcripts: Record<string, TranscriptDraft>;
}

const savedDraft = (work: CaseWorkPayload): Draft => ({ staffAnswers: work.staffAnswers, notes: work.notes, transcripts: {} });

/** The tab stays put while moving between cases, so a triage pass over Pruebas stays on Pruebas. */
let lastTab: CaseTab = 'answers';

export function CaseView({ item, onSelect, onOpenDraft }: { item: OpenedCase; onSelect(code: string): void; onOpenDraft(): void }) {
  const { locale, cases, session, saveWork } = useAdmin();
  const s = useStrings(S);
  const notesId = useId();
  const scrollRef = useRef<HTMLDivElement>(null);
  const [tab, setTabState] = useState<CaseTab>(lastTab);
  const [draft, setDraft] = useState<Draft>(() => savedDraft(item.work));
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState(false);
  const email = session.state === 'ready' ? session.email : '';

  const setTab = useCallback((next: CaseTab) => {
    lastTab = next;
    setTabState(next);
  }, []);

  const audit = useAuditLog(item);
  const showIdentity = () => {
    setTab('consent');
    scrollRef.current?.scrollTo({ top: 0 });
  };
  const identity = useIdentityReveal(item, () => {
    showIdentity();
    audit.reload();
  });
  const related = useMemo(() => similarCases(item, cases, 5), [item, cases]);
  const recordings = useMemo(() => {
    const byQuestion = new Map<string, EvidenceItem[]>();
    for (const e of item.testimony.evidence) {
      if (!e.recording) continue;
      const list = byQuestion.get(e.recording.questionId) ?? [];
      list.push(e);
      byQuestion.set(e.recording.questionId, list);
    }
    return byQuestion;
  }, [item.testimony.evidence]);

  const savedTranscripts = item.work.transcripts;
  const notesDirty = draft.notes !== item.work.notes;
  const answersDirty = JSON.stringify(draft.staffAnswers) !== JSON.stringify(item.work.staffAnswers);
  const transcriptsDirty = Object.entries(draft.transcripts).some(([id, t]) => t.text !== (savedTranscripts?.[id]?.text ?? ''));
  const dirty = notesDirty || answersDirty || transcriptsDirty;
  const unsaved = useMemo(
    () =>
      new Set<CaseTab>([
        ...(answersDirty || transcriptsDirty ? (['answers'] as const) : []),
        ...(notesDirty ? (['notes'] as const) : []),
        ...(transcriptsDirty ? (['evidence'] as const) : []),
      ]),
    [answersDirty, notesDirty, transcriptsDirty],
  );

  const setTranscript = useCallback((uploadId: string, transcript: TranscriptDraft) => {
    setDraft((d) => ({ ...d, transcripts: { ...d.transcripts, [uploadId]: transcript } }));
  }, []);
  const transcriptsContext = useMemo(
    () => ({ saved: savedTranscripts ?? {}, drafts: draft.transcripts, set: setTranscript }),
    [savedTranscripts, draft.transcripts, setTranscript],
  );

  useEffect(() => {
    setCaseDirty(dirty);
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);
  useEffect(() => () => setCaseDirty(false), []);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: 0 });
  }, [tab]);

  const setStaff = useCallback((id: string, answer: Answer | undefined) => {
    setDraft((d) => {
      const next = { ...d.staffAnswers };
      if (answer) next[id] = answer;
      else delete next[id];
      return { ...d, staffAnswers: next };
    });
  }, []);

  const save = async () => {
    if (!dirty || saving) return;
    setSaving(true);
    setSaveError(false);
    // A changed transcript is stamped with who saved it and when; an emptied one is removed.
    const transcripts = { ...savedTranscripts };
    const at = new Date().toISOString();
    for (const [id, t] of Object.entries(draft.transcripts)) {
      if (t.text === (transcripts[id]?.text ?? '')) continue;
      if (t.text.trim()) transcripts[id] = { text: t.text, engine: t.engine, by: email, at };
      else delete transcripts[id];
    }
    try {
      await saveWork(item.code, {
        ...item.work,
        staffAnswers: draft.staffAnswers,
        notes: draft.notes,
        transcripts: Object.keys(transcripts).length ? transcripts : undefined,
      });
    } catch {
      setSaveError(true);
    } finally {
      setSaving(false);
    }
  };
  const saveRef = useRef(save);
  saveRef.current = save;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 's') {
        e.preventDefault();
        void saveRef.current();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  const discard = () => {
    if (!window.confirm(s.discardConfirm)) return;
    setDraft(savedDraft(item.work));
    setSaveError(false);
  };

  const addNote = async (label: string, text: string) => {
    const entry = { at: new Date(), email, label, text };
    await saveWork(item.code, { ...item.work, notes: appendNote(item.work.notes, entry) });
    setDraft((d) => ({ ...d, notes: appendNote(d.notes, entry) }));
  };

  const select = (code: string) => {
    if (code === item.code || !confirmLeave(locale)) return;
    setCaseDirty(false);
    onSelect(code);
  };

  return (
    <div className="case-frame">
      <TranscriptsContext.Provider value={transcriptsContext}>
        <article className="case" aria-label={item.code} data-urgent={item.testimony.urgent || undefined}>
          <CaseHeader
            item={item}
            tab={tab}
            counts={{ evidence: item.testimony.evidence.length, related: related.length }}
            unsaved={unsaved}
            onTab={setTab}
            onOpenDraft={onOpenDraft}
          />
          <div className="case-tear" aria-hidden="true" />
          <CaseRail item={item} related={related} identity={identity} audit={audit} appendNote={addNote} onSelect={select} onTab={setTab} onShowIdentity={showIdentity} />
          <div className="case-scroll" ref={scrollRef} role="tabpanel" id={panelId(tab)} aria-labelledby={tabId(tab)} tabIndex={0}>
            <div className="case-content">
              {tab === 'answers' ? (
                <AnswersPanel
                  instrument={item.instrument}
                  answers={item.testimony.answers}
                  staff={draft.staffAnswers}
                  recordings={recordings}
                  onStaffChange={setStaff}
                />
              ) : null}
              {tab === 'notes' ? (
                <section className="case-panel" aria-labelledby={`${notesId}-h`}>
                  <h2 id={`${notesId}-h`} className="case-h2">
                    <label htmlFor={notesId}>{s.notes}</label>
                  </h2>
                  <p className="help case-help">{s.notesHelp}</p>
                  <textarea
                    id={notesId}
                    className="field field-ruled case-notes"
                    maxLength={20_000}
                    value={draft.notes}
                    onChange={(e) => setDraft((d) => ({ ...d, notes: e.target.value }))}
                  />
                </section>
              ) : null}
              {tab === 'consent' ? <ConsentPanel item={item} identity={identity} /> : null}
              {tab === 'evidence' ? <EvidencePanel item={item} /> : null}
              {tab === 'related' ? <RelatedPanel item={item} related={related} onSelect={select} /> : null}
              {tab === 'audit' ? <AuditPanel state={audit.state} reload={audit.reload} /> : null}
            </div>
          </div>
          <div className="case-savebar" data-dirty={dirty || saveError || undefined}>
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
                <span>{s.savedBy(item.record.workUpdatedBy, formatDateTime(item.record.workUpdatedAt, locale))}</span>
              ) : (
                <span>{s.neverSaved}</span>
              )}
            </p>
            {dirty ? (
              <div className="case-save-actions">
                <button type="button" className="btn btn-quiet case-btn-sm" onClick={discard} disabled={saving}>
                  {s.discard}
                </button>
                <button
                  type="button"
                  className="btn case-btn-sm case-btn-strong"
                  onClick={() => void save()}
                  disabled={saving}
                  aria-busy={saving}
                  aria-keyshortcuts="Control+S Meta+S"
                  title={s.saveShortcut}
                >
                  <Icon name={saving ? 'clock' : 'check'} small />
                  {saving ? s.saving : s.save}
                </button>
              </div>
            ) : null}
          </div>
        </article>
      </TranscriptsContext.Provider>
      <RevealDialog identity={identity} />
    </div>
  );
}

/** The desk with no case open: an empty sheet outline, and the keys that move through the list. */
export function NoCase({ missing }: { missing: boolean }) {
  const s = useStrings(S);
  return (
    <div className="case-frame">
      <div className="case-none" role="status">
        <span className="case-none-icon" aria-hidden="true">
          <Icon name={missing ? 'alert' : 'inbox'} />
        </span>
        <h1 className="case-none-title">{missing ? s.missingCase : s.noCase}</h1>
        <p className="case-none-help">{missing ? s.missingHelp : s.noCaseHelp}</p>
        {missing ? null : (
          <p className="case-none-keys" aria-hidden="true">
            <kbd>J</kbd>
            <kbd>K</kbd>
            <kbd>/</kbd>
          </p>
        )}
      </div>
    </div>
  );
}
