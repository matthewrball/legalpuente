import type { EvidenceItem, StaffTranscript } from '@legalpuente/schema';
import { Icon } from '@legalpuente/ui/Icon';
import { createContext, useContext, useEffect, useId, useRef, useState, useSyncExternalStore } from 'react';
import { useAdmin, useStrings } from '../store';
import { activeTranscription, transcribeRecording, type TranscribeLanguage, type TranscribeProgress } from '../transcribe/client';
import type { EvidenceFile } from './Evidence';
import { formatDateTime } from './format';
import { S } from './strings';

/** A transcript being reviewed or typed, before Save work stamps it with the author and time. */
export interface TranscriptDraft {
  text: string;
  engine: StaffTranscript['engine'];
}

interface Transcripts {
  /** Saved in the sealed case work, by uploadId. */
  saved: Readonly<Record<string, StaffTranscript>>;
  /** What the editors show, by uploadId; saved with the rest of the case work. */
  drafts: Readonly<Record<string, TranscriptDraft>>;
  set(uploadId: string, draft: TranscriptDraft): void;
}

export const TranscriptsContext = createContext<Transcripts | null>(null);

export function useTranscripts(): Transcripts {
  const value = useContext(TranscriptsContext);
  if (!value) throw new Error('useTranscripts outside TranscriptsContext');
  return value;
}

/** Where a recording's text stands: transcribed by staff (saved or not yet), on the phone, or still pending. */
export function TranscriptStatus({ item }: { item: EvidenceItem }) {
  const { locale } = useAdmin();
  const s = useStrings(S);
  const { saved, drafts } = useTranscripts();
  if (!item.recording) return null;
  const done = saved[item.uploadId];
  const draft = drafts[item.uploadId];
  if (draft && draft.text !== (done?.text ?? '')) {
    return (
      <span className="chip case-chip-pending">
        <Icon name="pencil" small />
        {s.transcriptUnsaved}
      </span>
    );
  }
  if (done) {
    return (
      <span className="chip">
        <Icon name="check" small />
        {s.transcribedBy(done.by, formatDateTime(done.at, locale))}
      </span>
    );
  }
  return item.recording.transcription === 'pending' ? (
    <span className="chip case-chip-pending">
      <Icon name="clock" small />
      {s.transcriptPending}
    </span>
  ) : (
    <span className="chip">
      <Icon name="check" small />
      {s.transcribedOnDevice}
    </span>
  );
}

type Job =
  | { phase: 'idle'; detected?: string | null; empty?: boolean }
  | { phase: 'running'; progress: TranscribeProgress }
  | { phase: 'error' };

/**
 * Transcript of one voice recording, reviewed by staff: run Whisper on this computer, or type it while listening.
 * The audio is decrypted the same way playback does; neither it nor the text leaves the browser except in the
 * sealed case work.
 */
export function RecordingTranscript({ item, file }: { item: EvidenceItem; file: EvidenceFile }) {
  const { locale } = useAdmin();
  const s = useStrings(S);
  const { drafts, saved, set } = useTranscripts();
  const id = useId();
  const [language, setLanguage] = useState<TranscribeLanguage>('es');
  const [job, setJob] = useState<Job>({ phase: 'idle' });
  const [typing, setTyping] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const active = useSyncExternalStore(activeTranscription.subscribe, activeTranscription.get);
  useEffect(() => () => abortRef.current?.abort(), []);

  const uploadId = item.uploadId;
  const draft = drafts[uploadId] ?? (saved[uploadId] ? { text: saved[uploadId].text, engine: saved[uploadId].engine } : null);
  const running = job.phase === 'running';
  const otherRunning = active !== null && active !== uploadId;
  const editorOpen = running || typing || draft !== null;

  const transcribe = async () => {
    if (draft?.text.trim() && !window.confirm(s.replaceTranscript)) return;
    const blob = await file.open(false);
    if (!blob) return;
    const controller = new AbortController();
    abortRef.current = controller;
    setJob({ phase: 'running', progress: { stage: 'decoding' } });
    try {
      const result = await transcribeRecording(uploadId, blob, language, (progress) => setJob({ phase: 'running', progress }), controller.signal);
      if (result.text) set(uploadId, { text: result.text, engine: 'whisper_local' });
      setJob({ phase: 'idle', detected: language === 'auto' ? result.detected : null, empty: !result.text });
    } catch {
      setJob(controller.signal.aborted ? { phase: 'idle' } : { phase: 'error' });
    } finally {
      abortRef.current = null;
    }
  };

  const typeIt = () => {
    setTyping(true);
    if (file.state.phase !== 'open') void file.open(true);
    requestAnimationFrame(() => document.getElementById(id)?.focus());
  };

  const text = running && job.progress.stage === 'transcribing' ? job.progress.text : (draft?.text ?? '');

  return (
    <div className="case-transcript">
      {editorOpen ? (
        <div className="case-transcript-editor">
          <label htmlFor={id} className="case-transcript-label">
            {s.transcript}
          </label>
          <p className="help" id={`${id}-help`}>
            {running ? s.transcriptRunningHelp : draft?.engine === 'whisper_local' ? s.transcriptMachineHelp : s.transcriptManualHelp}
          </p>
          <textarea
            id={id}
            className="field case-textarea case-transcript-text"
            data-engine={running ? 'whisper_local' : draft?.engine}
            aria-describedby={`${id}-help`}
            rows={6}
            maxLength={100_000}
            readOnly={running}
            value={text}
            onChange={(e) => set(uploadId, { text: e.target.value, engine: draft?.text.trim() ? draft.engine : 'manual' })}
          />
        </div>
      ) : null}
      {running ? <TranscribeProgressBar progress={job.progress} onCancel={() => abortRef.current?.abort()} /> : null}
      {!running ? (
        <div className="case-transcript-actions">
          <button type="button" className="btn btn-line case-btn-sm" onClick={() => void transcribe()} disabled={otherRunning || file.state.phase === 'opening'}>
            <Icon name="layers" small />
            {draft?.text.trim() && draft.engine === 'whisper_local' ? s.transcribeAgain : s.transcribe}
          </button>
          <label className="case-transcript-lang">
            <span className="sr-only">{s.transcriptLanguage}</span>
            <select className="case-select" value={language} onChange={(e) => setLanguage(e.target.value as TranscribeLanguage)} disabled={otherRunning}>
              <option value="es">{s.languageSpanish}</option>
              <option value="auto">{s.languageDetect}</option>
            </select>
          </label>
          {!editorOpen ? (
            <button type="button" className="btn btn-quiet case-btn-sm" onClick={typeIt}>
              <Icon name="pencil" small />
              {s.typeTranscript}
            </button>
          ) : null}
          {otherRunning ? <span className="case-transcript-note">{s.otherTranscribing}</span> : null}
        </div>
      ) : null}
      {job.phase === 'idle' && job.detected ? (
        <p className="case-transcript-note">
          {s.detectedLanguage(new Intl.DisplayNames([locale], { type: 'language' }).of(job.detected) ?? job.detected)}
        </p>
      ) : null}
      {job.phase === 'idle' && job.empty ? <p className="case-transcript-note">{s.noSpeech}</p> : null}
      {job.phase === 'error' ? (
        <p className="case-error" role="alert">
          <Icon name="alert" small />
          {s.transcribeError}
        </p>
      ) : null}
    </div>
  );
}

function TranscribeProgressBar({ progress, onCancel }: { progress: TranscribeProgress; onCancel(): void }) {
  const s = useStrings(S);
  const [label, value, max] =
    progress.stage === 'decoding'
      ? [s.transcribeDecoding, undefined, undefined]
      : progress.stage === 'loading'
        ? [s.transcribeLoading(progress.fraction), progress.fraction ?? undefined, 1]
        : [s.transcribeParts(progress.done, progress.total), progress.done, progress.total];
  return (
    <div className="case-transcript-progress" role="status">
      <span className="case-transcript-progress-label">{label}</span>
      <progress className="case-progress" value={value} max={max} aria-label={label} />
      <button type="button" className="btn btn-quiet case-btn-sm" onClick={onCancel}>
        <Icon name="close" small />
        {s.cancel}
      </button>
    </div>
  );
}
