import type { EvidenceItem } from '@legalpuente/schema';
import { Icon } from '@legalpuente/ui/Icon';
import { useEffect, useRef, useState } from 'react';
import { AdminApiError } from '../api';
import type { OpenedCase } from '../model';
import { useAdmin, useStrings } from '../store';
import { extensionFor, formatDateTime, humanSize, previewKind, shortHash } from './format';
import { KIND_ICON, S } from './strings';

interface Opened {
  url: string;
  verified: boolean;
}

type State = { phase: 'idle' } | { phase: 'opening' } | { phase: 'open'; file: Opened } | { phase: 'error'; message: string };

export function EvidencePanel({ item }: { item: OpenedCase }) {
  const s = useStrings(S);
  const evidence = item.testimony.evidence;
  return (
    <section className="case-block" aria-labelledby="case-evidence" id="case-sec-evidence">
      <h2 id="case-evidence" className="case-h2">
        {s.evidence} <span className="num ink-2 case-count">{evidence.length}</span>
      </h2>
      {evidence.length === 0 ? (
        <p className="case-muted">{s.noEvidence}</p>
      ) : (
        <ol className="case-evidence">
          {evidence.map((e, i) => (
            <EvidenceRow key={e.id} code={item.code} index={i} item={e} />
          ))}
        </ol>
      )}
    </section>
  );
}

function EvidenceRow({ code, index, item }: { code: string; index: number; item: EvidenceItem }) {
  const { locale, openEvidence } = useAdmin();
  const s = useStrings(S);
  const [state, setState] = useState<State>({ phase: 'idle' });
  const urlRef = useRef<string | null>(null);

  useEffect(
    () => () => {
      if (urlRef.current) URL.revokeObjectURL(urlRef.current);
    },
    [],
  );

  const open = async () => {
    setState({ phase: 'opening' });
    try {
      const { blob, verified } = await openEvidence(item);
      if (urlRef.current) URL.revokeObjectURL(urlRef.current);
      urlRef.current = URL.createObjectURL(blob);
      setState({ phase: 'open', file: { url: urlRef.current, verified } });
    } catch (error) {
      const message =
        error instanceof AdminApiError && (error.status === 503 || error.code === 'evidence_storage_unavailable')
          ? s.storageOff
          : error instanceof AdminApiError && error.status === 404
            ? s.notFound
            : s.evidenceError;
      setState({ phase: 'error', message });
    }
  };

  const close = () => {
    if (urlRef.current) URL.revokeObjectURL(urlRef.current);
    urlRef.current = null;
    setState({ phase: 'idle' });
  };

  const kind = previewKind(item.mimeType);
  const name = `${code}-${index + 1}.${extensionFor(item.mimeType)}`;

  return (
    <li className="case-file">
      <div className="case-file-row">
        <span className="case-file-icon carbon">
          <Icon name={KIND_ICON[item.kind]} />
        </span>
        <div className="case-file-main">
          <p className="case-file-desc">{item.description?.trim() || name}</p>
          <p className="case-file-meta ink-2">
            <span className="num">{item.mimeType}</span>
            <span className="num">{humanSize(item.size, locale)}</span>
            {item.fileModifiedAt ? <span className="num">{formatDateTime(item.fileModifiedAt, locale)}</span> : null}
            <span title={item.sha256}>
              {s.fingerprint} <span className="num carbon">{shortHash(item.sha256)}</span>
            </span>
          </p>
          <p className="case-file-flags">
            <span className="chip">
              <Icon name={item.metadataStripped ? 'shield' : 'alert'} small />
              {item.metadataStripped ? s.stripped : s.notStripped}
            </span>
            {state.phase === 'open' ? (
              state.file.verified ? (
                <span className="chip">
                  <Icon name="check" small />
                  {s.verified}
                </span>
              ) : null
            ) : null}
          </p>
        </div>
        <div className="case-file-actions">
          {state.phase === 'open' ? (
            <>
              <a className="btn btn-line" href={state.file.url} download={name}>
                <Icon name="download" small />
                {s.download}
              </a>
              <button type="button" className="btn btn-quiet" onClick={close}>
                {s.close}
              </button>
            </>
          ) : (
            <button type="button" className="btn btn-line" onClick={open} disabled={state.phase === 'opening'}>
              <Icon name="eye" small />
              {state.phase === 'opening' ? s.opening : s.open}
            </button>
          )}
        </div>
      </div>
      {state.phase === 'error' ? (
        <p className="case-error" role="alert">
          <Icon name="alert" small />
          {state.message}
        </p>
      ) : null}
      {state.phase === 'open' ? (
        <div className="case-preview">
          {!state.file.verified ? (
            <p className="case-mismatch" role="alert">
              <Icon name="alert" small />
              {s.mismatch}
            </p>
          ) : null}
          {kind === 'image' ? <img src={state.file.url} alt={item.description ?? name} /> : null}
          {kind === 'audio' ? <audio controls src={state.file.url} /> : null}
          {kind === 'video' ? <video controls src={state.file.url} /> : null}
          {kind === 'pdf' ? <iframe src={state.file.url} title={name} /> : null}
          {kind === 'none' ? <p className="case-muted">{s.noPreview}</p> : null}
        </div>
      ) : null}
    </li>
  );
}
