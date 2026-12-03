import { useEffect, useId, useRef, useState } from 'react';
import { isDictationModelCached, useDictation, type DictationError } from '../dictation/useDictation';
import { useApp, useStrings } from '../store';
import { Icon } from '@legalpuente/ui/Icon';

const S = {
  es: {
    dictate: 'Dictar',
    stop: 'Detener',
    cancel: 'Cancelar',
    working: 'Escribiendo…',
    private: 'El audio no sale de su teléfono',
    recording: 'Grabando',
    transcribing: 'Pasando su voz a texto…',
    loading: 'Preparando el dictado',
    added: 'Se agregó el texto dictado al final de su respuesta.',
    confirmTitle: 'Antes de dictar por primera vez',
    confirmBody:
      'Su teléfono necesita descargar, una sola vez, el programa que convierte la voz en texto. Son entre 70 y 170 MB según el teléfono; si puede, use wifi.',
    confirmPrivate:
      'Su voz se convierte en texto aquí mismo. El audio no sale de su teléfono y no se guarda.',
    confirmYes: 'Descargar y dictar',
    confirmNo: 'Ahora no',
    errors: {
      'mic-denied':
        'El teléfono no dio permiso para usar el micrófono. Puede permitirlo en los ajustes del navegador, o escribir su respuesta.',
      'mic-unavailable': 'No encontramos un micrófono que funcione. Puede escribir su respuesta.',
      'model-load-failed': 'No se pudo descargar el dictado. Revise su conexión e intente de nuevo.',
      'audio-failed': 'No se pudo grabar el audio. Intente de nuevo.',
      'transcription-failed':
        'No se pudo pasar el audio a texto. Intente de nuevo; lo que ya escribió sigue aquí.',
    } satisfies Record<DictationError['code'], string>,
  },
  en: {
    dictate: 'Dictate',
    stop: 'Stop',
    cancel: 'Cancel',
    working: 'Writing…',
    private: 'The audio never leaves your phone',
    recording: 'Recording',
    transcribing: 'Turning your voice into text…',
    loading: 'Getting dictation ready',
    added: 'The dictated text was added to the end of your answer.',
    confirmTitle: 'Before you dictate for the first time',
    confirmBody:
      'Your phone needs to download, only once, the program that turns speech into text. It is 70 to 170 MB depending on the phone; use wifi if you can.',
    confirmPrivate: 'Your voice is turned into text right here. The audio never leaves your phone and is not saved.',
    confirmYes: 'Download and dictate',
    confirmNo: 'Not now',
    errors: {
      'mic-denied':
        'The phone did not allow the microphone. You can allow it in the browser settings, or type your answer.',
      'mic-unavailable': 'We could not find a working microphone. You can type your answer.',
      'model-load-failed': 'Dictation could not be downloaded. Check your connection and try again.',
      'audio-failed': 'The audio could not be recorded. Please try again.',
      'transcription-failed': 'The audio could not be turned into text. Try again; what you already wrote is still here.',
    } satisfies Record<DictationError['code'], string>,
  },
};

/** Asked once per page load; after that the model is downloaded (or the person has agreed). */
let downloadAccepted = false;

/** Private on-device dictation for a long answer. Hidden where the browser cannot record. */
export function Dictate({ onText }: { onText: (text: string) => void }) {
  const { locale } = useApp();
  const s = useStrings(S);
  const [announce, setAnnounce] = useState('');
  const d = useDictation({
    locale,
    onText: (text) => {
      onText(text);
      setAnnounce(s.added);
    },
  });

  const [cached, setCached] = useState<boolean | null>(null);
  useEffect(() => {
    let live = true;
    void isDictationModelCached().then((value) => live && setCached(value));
    return () => {
      live = false;
    };
  }, []);

  const [confirming, setConfirming] = useState(false);
  const confirmRef = useRef<HTMLButtonElement>(null);
  const mainRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (confirming) confirmRef.current?.focus();
  }, [confirming]);

  const elapsed = useElapsed(d.status === 'recording');
  const uid = useId();
  const progressId = `${uid}-progress`;
  const confirmId = `${uid}-confirm`;

  if (!d.supported) return null;

  const busy = d.status === 'transcribing';
  const onMain = () => {
    setAnnounce('');
    if (d.status === 'recording') return void d.stop();
    if (d.status === 'loading-model') return d.cancel();
    if (d.status !== 'idle') return;
    if (!cached && !downloadAccepted) return setConfirming((open) => !open);
    void d.start();
  };

  const percent = Math.round(d.downloadProgress * 100);
  const minutes = Math.floor(elapsed / 60);
  const seconds = String(elapsed % 60).padStart(2, '0');

  return (
    <div className="qi-dictate">
      <div className="qi-dictate-row">
        <button
          ref={mainRef}
          type="button"
          className="btn btn-line"
          aria-disabled={busy || undefined}
          aria-expanded={d.status === 'idle' && !cached && !downloadAccepted ? confirming : undefined}
          onClick={onMain}
        >
          {d.status === 'recording' ? (
            <>
              <Icon name="stop" />
              {s.stop}
            </>
          ) : d.status === 'loading-model' ? (
            s.cancel
          ) : busy ? (
            s.working
          ) : (
            <>
              <Icon name="mic" />
              {s.dictate}
            </>
          )}
        </button>
        <div className="qi-dictate-side">
          {d.status === 'recording' ? (
            <span className="qi-rec">
              <span className="qi-rec-dot" aria-hidden="true" />
              {s.recording}{' '}
              <span className="num" aria-hidden="true">
                {minutes}:{seconds}
              </span>
            </span>
          ) : busy ? (
            <span className="qi-rec">{s.transcribing}</span>
          ) : null}
          <small>{s.private}</small>
        </div>
      </div>

      {d.status === 'loading-model' ? (
        <div className="qi-progress">
          <div className="qi-progress-label">
            <span id={progressId}>{s.loading}</span>
            <span className="num carbon">{percent} %</span>
          </div>
          <progress max={100} value={percent} aria-labelledby={progressId} />
        </div>
      ) : null}

      {confirming && d.status === 'idle' ? (
        <div className="qi-confirm" role="group" aria-labelledby={confirmId}>
          <p className="qi-confirm-title" id={confirmId}>
            {s.confirmTitle}
          </p>
          <p className="help">{s.confirmBody}</p>
          <p className="help">{s.confirmPrivate}</p>
          <div className="qi-confirm-actions">
            <button
              ref={confirmRef}
              type="button"
              className="btn btn-line"
              onClick={() => {
                downloadAccepted = true;
                setConfirming(false);
                mainRef.current?.focus();
                void d.start();
              }}
            >
              {s.confirmYes}
            </button>
            <button
              type="button"
              className="btn btn-quiet"
              onClick={() => {
                setConfirming(false);
                mainRef.current?.focus();
              }}
            >
              {s.confirmNo}
            </button>
          </div>
        </div>
      ) : null}

      {d.error ? (
        <p className="qi-error qi-dictate-error" role="alert">
          <Icon name="alert" small />
          {s.errors[d.error.code]}
        </p>
      ) : null}

      <p className="sr-only" aria-live="polite">
        {d.status === 'recording'
          ? s.recording
          : busy
            ? s.transcribing
            : d.status === 'loading-model'
              ? s.loading
              : announce}
      </p>
    </div>
  );
}

/** Whole seconds since `running` turned true; resets when it turns false. */
function useElapsed(running: boolean): number {
  const [elapsed, setElapsed] = useState(0);
  useEffect(() => {
    if (!running) return;
    const startedAt = Date.now();
    setElapsed(0);
    const timer = setInterval(() => setElapsed(Math.floor((Date.now() - startedAt) / 1000)), 1000);
    return () => clearInterval(timer);
  }, [running]);
  return elapsed;
}
