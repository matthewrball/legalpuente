import type { EvidenceItem } from '@legalpuente/schema';
import { Icon } from '@legalpuente/ui/Icon';
import { useEffect, useMemo, useRef, useState } from 'react';
import { AdminApiError } from '../api';
import type { OpenedCase } from '../model';
import { questionsOf } from '../similarity';
import { useAdmin, useStrings } from '../store';
import { extensionFor, formatDateTime, formatDuration, humanSize, previewKind, shortHash } from './format';
import { KIND_ICON, S } from './strings';
import { RecordingTranscript, TranscriptStatus } from './Transcript';

type Phase =
  | { phase: 'idle' }
  | { phase: 'opening' }
  | { phase: 'open'; blob: Blob; url: string; verified: boolean; autoPlay: boolean }
  | { phase: 'error'; message: string };

/** One sealed file, decrypted on demand. */
export interface EvidenceFile {
  state: Phase;
  /** Resolves to the decrypted file (already open: no new download), or null when it could not be opened. */
  open(autoPlay?: boolean): Promise<Blob | null>;
  close(): void;
}

/** Decrypts one sealed file on demand and keeps its object URL until closed or unmounted. Opening is audited. */
function useEvidenceFile(item: EvidenceItem): EvidenceFile {
  const { openEvidence } = useAdmin();
  const s = useStrings(S);
  const [state, setState] = useState<Phase>({ phase: 'idle' });
  const urlRef = useRef<string | null>(null);

  useEffect(
    () => () => {
      if (urlRef.current) URL.revokeObjectURL(urlRef.current);
    },
    [],
  );

  const open = async (autoPlay = true): Promise<Blob | null> => {
    if (state.phase === 'open') return state.blob;
    setState({ phase: 'opening' });
    try {
      const { blob, verified } = await openEvidence(item);
      if (urlRef.current) URL.revokeObjectURL(urlRef.current);
      urlRef.current = URL.createObjectURL(blob);
      setState({ phase: 'open', blob, url: urlRef.current, verified, autoPlay });
      return blob;
    } catch (error) {
      const message =
        error instanceof AdminApiError && (error.status === 503 || error.code === 'evidence_storage_unavailable')
          ? s.storageOff
          : error instanceof AdminApiError && error.status === 404
            ? s.notFound
            : s.evidenceError;
      setState({ phase: 'error', message });
      return null;
    }
  };

  const close = () => {
    if (urlRef.current) URL.revokeObjectURL(urlRef.current);
    urlRef.current = null;
    setState({ phase: 'idle' });
  };

  return { state, open, close };
}

/** Question ref ("D.1") for each recording, so a file in the list says which answer it belongs to. */
function recordingRefs(item: OpenedCase): Map<string, string> {
  const questions = questionsOf(item.instrument);
  const refs = new Map<string, string>();
  for (const e of item.testimony.evidence) {
    if (!e.recording) continue;
    refs.set(e.id, questions.get(e.recording.questionId)?.ref ?? e.recording.questionId);
  }
  return refs;
}

export function EvidencePanel({ item }: { item: OpenedCase }) {
  const s = useStrings(S);
  const evidence = item.testimony.evidence;
  const refs = useMemo(() => recordingRefs(item), [item]);
  return (
    <section className="case-panel" aria-labelledby="case-evidence">
      <h2 id="case-evidence" className="case-h2">
        {s.evidence} <span className="num case-h2-count">{evidence.length}</span>
      </h2>
      {evidence.length === 0 ? (
        <p className="case-empty-note">
          <Icon name="paperclip" small />
          {s.noEvidence}
        </p>
      ) : (
        <ol className="case-files">
          {evidence.map((e, i) => (
            <EvidenceRow key={e.id} code={item.code} index={i} item={e} recordingRef={refs.get(e.id)} />
          ))}
        </ol>
      )}
    </section>
  );
}

function EvidenceRow({ code, index, item, recordingRef }: { code: string; index: number; item: EvidenceItem; recordingRef?: string }) {
  const { locale } = useAdmin();
  const s = useStrings(S);
  const file = useEvidenceFile(item);
  const { state, open, close } = file;
  const kind = previewKind(item.mimeType);
  const name = `${code}-${index + 1}.${extensionFor(item.mimeType)}`;
  const title = item.description?.trim() || (recordingRef ? s.recordingFor(recordingRef) : name);

  return (
    <li className="case-file">
      <div className="case-file-row">
        <span className="case-file-icon">
          <Icon name={item.recording ? 'mic' : KIND_ICON[item.kind]} />
        </span>
        <div className="case-file-main">
          <p className="case-file-desc">{title}</p>
          <p className="case-file-meta">
            {item.recording ? <span className="num">{formatDuration(item.recording.durationMs)}</span> : null}
            <span className="num">{item.mimeType}</span>
            <span className="num">{humanSize(item.size, locale)}</span>
            {item.fileModifiedAt ? <span className="num">{formatDateTime(item.fileModifiedAt, locale)}</span> : null}
            <span title={item.sha256}>
              {s.fingerprint} <span className="num carbon">{shortHash(item.sha256)}</span>
            </span>
          </p>
          <p className="case-file-flags">
            <TranscriptStatus item={item} />
            <span className={item.metadataStripped ? 'chip' : 'chip case-chip-warn'}>
              <Icon name={item.metadataStripped ? 'shield' : 'alert'} small />
              {item.metadataStripped ? s.stripped : s.notStripped}
            </span>
            {state.phase === 'open' && state.verified ? (
              <span className="chip">
                <Icon name="check" small />
                {s.verified}
              </span>
            ) : null}
          </p>
        </div>
        <div className="case-file-actions">
          {state.phase === 'open' ? (
            <>
              <a className="btn btn-line case-btn-sm" href={state.url} download={name}>
                <Icon name="download" small />
                {s.download}
              </a>
              <button type="button" className="btn btn-quiet case-btn-sm" onClick={close}>
                {s.close}
              </button>
            </>
          ) : (
            <button type="button" className="btn btn-line case-btn-sm" onClick={() => void open()} disabled={state.phase === 'opening'} aria-busy={state.phase === 'opening'}>
              <Icon name={item.recording ? 'mic' : 'eye'} small />
              {state.phase === 'opening' ? s.opening : item.recording ? s.listen : s.open}
            </button>
          )}
        </div>
      </div>
      {state.phase === 'error' ? (
        <p className="case-error case-file-error" role="alert">
          <Icon name="alert" small />
          {state.message}
        </p>
      ) : null}
      {state.phase === 'open' ? (
        <div className="case-preview">
          {!state.verified ? <Mismatch /> : null}
          {kind === 'image' ? <img src={state.url} alt={item.description ?? name} /> : null}
          {kind === 'audio' ? <audio controls src={state.url} autoPlay={Boolean(item.recording) && state.autoPlay} /> : null}
          {kind === 'video' ? <video controls src={state.url} /> : null}
          {kind === 'pdf' ? <iframe src={state.url} title={name} /> : null}
          {kind === 'none' ? <p className="case-muted">{s.noPreview}</p> : null}
        </div>
      ) : null}
      {item.recording ? (
        <div className="case-file-transcript">
          <RecordingTranscript item={item} file={file} />
        </div>
      ) : null}
    </li>
  );
}

function Mismatch() {
  const s = useStrings(S);
  return (
    <p className="case-mismatch" role="alert">
      <Icon name="alert" small />
      {s.mismatch}
    </p>
  );
}

/** A voice recording next to the answer it belongs to: decrypt and play in place, and transcribe it. */
export function RecordingPlayer({ item }: { item: EvidenceItem }) {
  const s = useStrings(S);
  const file = useEvidenceFile(item);
  const { state, open, close } = file;
  return (
    <div className="case-rec">
      <div className="case-rec-row">
        <span className="case-rec-icon" aria-hidden="true">
          <Icon name="mic" small />
        </span>
        <span className="case-rec-label">
          {s.recording}
          {item.recording ? <span className="num case-rec-time"> · {formatDuration(item.recording.durationMs)}</span> : null}
        </span>
        <TranscriptStatus item={item} />
        {state.phase === 'open' ? (
          <button type="button" className="btn btn-quiet case-btn-sm" onClick={close}>
            {s.close}
          </button>
        ) : (
          <button type="button" className="btn btn-line case-btn-sm" onClick={() => void open()} disabled={state.phase === 'opening'} aria-busy={state.phase === 'opening'}>
            {state.phase === 'opening' ? s.opening : s.listen}
          </button>
        )}
      </div>
      {state.phase === 'error' ? (
        <p className="case-error" role="alert">
          <Icon name="alert" small />
          {state.message}
        </p>
      ) : null}
      {state.phase === 'open' ? (
        <>
          {!state.verified ? <Mismatch /> : null}
          <audio className="case-rec-audio" controls autoPlay={state.autoPlay} src={state.url} />
        </>
      ) : null}
      <RecordingTranscript item={item} file={file} />
    </div>
  );
}
