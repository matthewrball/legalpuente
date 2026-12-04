import { MAX_EVIDENCE_ITEMS } from '@legalpuente/schema';
import { Icon } from '@legalpuente/ui/Icon';
import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { probeCapability, type Capability } from '../dictation/capability';
import { recoveredRecordings } from '../dictation/recovery';
import {
  minutesThatFit,
  useDictation,
  type DictationErrorCode,
  type DictationNotice,
  type DictationTarget,
  type TakeResult,
} from '../dictation/useDictation';
import { recordingsAllowed, type DraftEvidence } from '../evidence';
import { useApp, useStrings } from '../store';

const S = {
  es: {
    dictate: 'Dictar',
    dictateField: (label: string) => `Dictar: ${label}`,
    checking: 'Revisando qué puede hacer este teléfono…',
    preflightTitle: 'Antes de dictar',
    engine: {
      speechReady: 'Su voz se pasa a texto aquí mismo, en este dispositivo. Ningún servicio externo la escucha.',
      speechInstall:
        'Su navegador descargará una sola vez el paquete de voz para pasar su voz a texto en este dispositivo. Ningún servicio externo la escucha.',
      whisperReady: 'Su voz se pasa a texto aquí mismo, en este teléfono. Ningún servicio externo la escucha.',
      whisperDownload: (mb: number) =>
        `Este teléfono necesita descargar una sola vez el programa que pasa la voz a texto (unos ${mb} MB). Si puede, use wifi. La descarga no envía nada de lo que usted diga.`,
    },
    noEngine: {
      unsupported: 'Este navegador no puede pasar la voz a texto dentro del teléfono.',
      'low-memory': 'Este teléfono no tiene memoria suficiente para pasar la voz a texto sin riesgo de que la página se cierre.',
      'low-storage': 'No queda espacio en este teléfono para el programa que pasa la voz a texto.',
      offline: 'Sin conexión no podemos preparar ahora el programa que pasa la voz a texto.',
    },
    pendingPlan:
      'Grabaremos su voz y el equipo la pasará a texto después, en sus propias computadoras. Su respuesta quedará marcada como «transcripción pendiente».',
    keepAudio:
      'La grabación se guarda cifrada en este teléfono y solo sale, cifrada, cuando usted envíe su relato, junto con sus pruebas. Solo el equipo autorizado puede abrirla.',
    voiceIdentifies: 'Su voz puede identificarle. Puede borrar cualquier grabación, o quedarse solo con el texto.',
    voiceIdentifiesNoText: 'Su voz puede identificarle. Puede borrar la grabación cuando quiera y escribir su respuesta.',
    keepToggle: 'Guardar también la grabación de mi voz',
    textOnlyNoConsent:
      'Usted no autorizó que guardemos grabaciones o recibamos pruebas, así que su voz no se guarda: solo queda el texto.',
    textOnlyFull: `Ya hay ${MAX_EVIDENCE_ITEMS} archivos en su relato, así que esta vez solo quedará el texto.`,
    noRecorder: 'Este navegador no puede guardar la grabación; solo quedará el texto.',
    unavailableNoConsent:
      'Como este teléfono no puede pasar la voz a texto y usted no autorizó guardar grabaciones, el dictado no está disponible. Puede escribir su respuesta.',
    unavailable: 'El dictado no está disponible en este teléfono. Puede escribir su respuesta.',
    lowStorage: (minutes: number) => `Queda poco espacio en este teléfono: alcanza para unos ${minutes} minutos de grabación.`,
    notSaved: 'Su avance no se guarda en este teléfono porque no eligió una clave: si la página se cierra, se perderá lo dictado.',
    start: 'Empezar a grabar',
    notNow: 'Ahora no',
    preparing: 'Preparando el dictado',
    downloading: 'Descargando una sola vez. Puede cancelar y escribir mientras tanto.',
    recording: 'Grabando',
    paused: 'En pausa',
    finishing: 'Terminando…',
    finishingWaiting: (n: number) => (n === 1 ? 'Pasando a texto la última parte…' : `Pasando a texto: faltan ${n} partes…`),
    pause: 'Pausar',
    resume: 'Seguir grabando',
    stop: 'Terminar',
    discard: 'Descartar',
    discardAsk: 'Se borrarán esta grabación y lo que se dictó en ella.',
    discardYes: 'Sí, descartar',
    cancel: 'Cancelar',
    liveLabel: 'Lo que va dictando',
    liveEmpty: 'Hable con calma; el texto aparecerá aquí.',
    livePending: 'Este teléfono no pasa la voz a texto: el equipo transcribirá la grabación.',
    keepingAudio: 'Se guarda la grabación de su voz.',
    textOnly: 'Solo se guarda el texto.',
    review: 'Revise el texto: el dictado puede equivocarse. Puede corregirlo arriba.',
    more: 'Seguir dictando',
    redo: 'Volver a grabar',
    redoAsk: 'Se borrarán la última grabación y el texto que se dictó en ella, y empezará una nueva.',
    redoAskEdited: 'Usted cambió ese texto, así que lo dejaremos; solo se borrará la última grabación.',
    redoYes: 'Volver a grabar',
    recordingsLabel: 'Grabaciones de esta respuesta',
    recordingN: (n: number) => `Grabación ${n}`,
    transcribed: 'Pasada a texto en el teléfono',
    pending: 'Transcripción pendiente',
    recovered: 'Recuperada tras una interrupción',
    listen: 'Escuchar',
    hide: 'Ocultar',
    remove: 'Borrar grabación',
    removeAsk: '¿Borrar esta grabación? El texto se queda.',
    removeYes: 'Sí, borrar',
    notices: {
      'auto-paused': 'Pausamos la grabación porque la aplicación pasó a segundo plano. Lo grabado está guardado.',
      'mic-lost': 'El micrófono se detuvo. Guardamos lo que alcanzó a decir.',
      'transcription-stopped':
        'El paso a texto se detuvo. La grabación sigue y el equipo transcribirá lo que falte.',
      'storage-full': 'El teléfono se quedó sin espacio. Guardamos lo grabado hasta ahora.',
    } satisfies Record<DictationNotice, string>,
    errors: {
      'mic-denied':
        'El teléfono no dio permiso para usar el micrófono. Puede permitirlo en los ajustes del navegador, o escribir su respuesta.',
      'mic-unavailable': 'No encontramos un micrófono que funcione. Puede escribir su respuesta.',
      'install-failed':
        'Este navegador no pudo preparar su paquete de voz. Toque «Dictar» de nuevo: probaremos otra forma de pasar la voz a texto, o grabaremos para que el equipo la transcriba.',
      'model-load-failed':
        'No se pudo preparar el programa de dictado. Toque «Dictar» de nuevo para grabar su voz y que el equipo la transcriba, o escriba su respuesta.',
      'save-failed': 'No se pudo guardar la grabación completa en el teléfono. Lo que se alcanzó a guardar sigue aquí.',
      'engine-failed': 'No se pudo pasar la voz a texto. Lo que ya escribió sigue aquí.',
    } satisfies Record<DictationErrorCode, string>,
  },
  en: {
    dictate: 'Dictate',
    dictateField: (label: string) => `Dictate: ${label}`,
    checking: 'Checking what this phone can do…',
    preflightTitle: 'Before you dictate',
    engine: {
      speechReady: 'Your voice is turned into text right here, on this device. No outside service listens to it.',
      speechInstall:
        'Your browser will download, once, the voice pack that turns your voice into text on this device. No outside service listens to it.',
      whisperReady: 'Your voice is turned into text right here, on this phone. No outside service listens to it.',
      whisperDownload: (mb: number) =>
        `This phone needs to download, once, the program that turns speech into text (about ${mb} MB). Use wifi if you can. The download sends nothing you say.`,
    },
    noEngine: {
      unsupported: 'This browser cannot turn speech into text inside the phone.',
      'low-memory': 'This phone does not have enough memory to turn speech into text without risking the page closing.',
      'low-storage': 'There is no space left on this phone for the program that turns speech into text.',
      offline: 'Without a connection we cannot prepare the speech-to-text program right now.',
    },
    pendingPlan:
      'We will record your voice and the team will turn it into text later, on their own computers. Your answer will be marked “transcription pending”.',
    keepAudio:
      'The recording is kept encrypted on this phone and only leaves it, encrypted, when you send your account, together with your evidence. Only the authorized team can open it.',
    voiceIdentifies: 'Your voice can identify you. You can delete any recording, or keep only the text.',
    voiceIdentifiesNoText: 'Your voice can identify you. You can delete the recording at any time and type your answer.',
    keepToggle: 'Also keep the recording of my voice',
    textOnlyNoConsent:
      'You did not authorize us to keep recordings or receive evidence, so your voice is not kept: only the text remains.',
    textOnlyFull: `Your account already has ${MAX_EVIDENCE_ITEMS} files, so this time only the text will remain.`,
    noRecorder: 'This browser cannot keep the recording; only the text will remain.',
    unavailableNoConsent:
      'Because this phone cannot turn speech into text and you did not authorize keeping recordings, dictation is not available. You can type your answer.',
    unavailable: 'Dictation is not available on this phone. You can type your answer.',
    lowStorage: (minutes: number) => `This phone is low on space: enough for about ${minutes} minutes of recording.`,
    notSaved: 'Your progress is not saved on this phone because you did not choose a PIN: if the page closes, what you dictated will be lost.',
    start: 'Start recording',
    notNow: 'Not now',
    preparing: 'Getting dictation ready',
    downloading: 'Downloading, only once. You can cancel and type meanwhile.',
    recording: 'Recording',
    paused: 'Paused',
    finishing: 'Finishing…',
    finishingWaiting: (n: number) => (n === 1 ? 'Turning the last part into text…' : `Turning into text: ${n} parts left…`),
    pause: 'Pause',
    resume: 'Resume recording',
    stop: 'Finish',
    discard: 'Discard',
    discardAsk: 'This recording and what was dictated in it will be deleted.',
    discardYes: 'Yes, discard',
    cancel: 'Cancel',
    liveLabel: 'What you have dictated',
    liveEmpty: 'Speak calmly; the text will appear here.',
    livePending: 'This phone does not turn speech into text: the team will transcribe the recording.',
    keepingAudio: 'The recording of your voice is kept.',
    textOnly: 'Only the text is kept.',
    review: 'Check the text: dictation can make mistakes. You can correct it above.',
    more: 'Keep dictating',
    redo: 'Record again',
    redoAsk: 'The last recording and the text dictated in it will be deleted, and a new one will start.',
    redoAskEdited: 'You changed that text, so we will keep it; only the last recording will be deleted.',
    redoYes: 'Record again',
    recordingsLabel: 'Recordings for this answer',
    recordingN: (n: number) => `Recording ${n}`,
    transcribed: 'Turned into text on the phone',
    pending: 'Transcription pending',
    recovered: 'Recovered after an interruption',
    listen: 'Listen',
    hide: 'Hide',
    remove: 'Delete recording',
    removeAsk: 'Delete this recording? The text stays.',
    removeYes: 'Yes, delete',
    notices: {
      'auto-paused': 'We paused the recording because the app went to the background. What was recorded is saved.',
      'mic-lost': 'The microphone stopped. We kept what you managed to say.',
      'transcription-stopped': 'Speech-to-text stopped. The recording continues and the team will transcribe the rest.',
      'storage-full': 'The phone ran out of space. We kept what was recorded so far.',
    } satisfies Record<DictationNotice, string>,
    errors: {
      'mic-denied':
        'The phone did not allow the microphone. You can allow it in the browser settings, or type your answer.',
      'mic-unavailable': 'We could not find a working microphone. You can type your answer.',
      'install-failed':
        'This browser could not prepare its voice pack. Tap “Dictate” again: we will try another way to turn speech into text, or record it for the team to transcribe.',
      'model-load-failed':
        'The dictation program could not be prepared. Tap “Dictate” again to record your voice for the team to transcribe, or type your answer.',
      'save-failed': 'The whole recording could not be saved on the phone. What was saved is still here.',
      'engine-failed': 'Speech could not be turned into text. What you already wrote is still here.',
    } satisfies Record<DictationErrorCode, string>,
  },
};

type Strings = (typeof S)['es'];

/** The person confirmed the explanation in this page load, for this engine. */
let confirmed: { engine: Capability['engine']; keepAudio: boolean } | null = null;

const LOW_STORAGE_MB = 60;

export interface DictateProps {
  target: DictationTarget;
  /** The field's current text. */
  value: string;
  /**
   * Replace the field's text. `transcriptPending` (main answers only) is true while a kept recording of this
   * answer still has no transcript.
   */
  onChange: (text: string, flags: { dictated: true; transcriptPending?: boolean }) => void;
  /** Field-sized: a microphone button beside the field instead of a full bar under it. */
  compact?: boolean;
  /** Name of the field for the compact button ("Dictar: Descripción breve"). */
  fieldLabel?: string;
  /** The field itself; the panel renders under it. */
  children: ReactNode;
}

function formatClock(ms: number): string {
  const total = Math.floor(ms / 1000);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const sec = String(total % 60).padStart(2, '0');
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${sec}` : `${m}:${sec}`;
}

const joinText = (base: string, addition: string) => {
  const trimmed = base.trimEnd();
  return trimmed ? `${trimmed} ${addition}` : addition;
};

/**
 * Dictation for one text field: a long-answer voice flow with a timer, pause, a scrolling live transcript, and
 * after each take: keep dictating, record again, listen or delete recordings. Hidden where the browser cannot
 * open a microphone. Never offered in the identity sheet (a voice recording there would carry identity into the
 * testimony, which is sealed to a different key).
 */
export function Dictate({ target, value, onChange, compact, fieldLabel, children }: DictateProps) {
  const app = useApp();
  const { draft, locale, persisted } = app;
  const s = useStrings(S);
  const uid = useId();

  const valueRef = useRef(value);
  useEffect(() => {
    valueRef.current = value;
  });

  const myRecordings = (draft?.evidence ?? []).filter(
    (e) => e.recording?.questionId === target.questionId && e.recording.field === target.field,
  );
  const mainField = target.field === undefined;
  const pendingAfter = (list: readonly DraftEvidence[]) =>
    mainField ? list.some((e) => e.recording?.transcription === 'pending') : undefined;

  const [lastTake, setLastTake] = useState<(TakeResult & { valueAfter: string }) | null>(null);

  const d = useDictation(target, {
    onSegment: (text) => {
      const next = joinText(valueRef.current, text);
      valueRef.current = next;
      onChange(next, { dictated: true });
    },
    onTakeStart: (pending) => {
      if (pending && mainField) onChange(valueRef.current, { dictated: true, transcriptPending: true });
    },
    onTakeEnd: (result) => {
      setLastTake({ ...result, valueAfter: valueRef.current });
      if (mainField) {
        const pending = result.transcription === 'pending' && result.recordingId !== null;
        onChange(valueRef.current, { dictated: true, transcriptPending: pending || pendingAfter(myRecordings) });
      }
    },
    onDiscard: (text) => {
      const current = valueRef.current;
      if (text && current.endsWith(text)) {
        const next = current.slice(0, current.length - text.length).trimEnd();
        valueRef.current = next;
        onChange(next, { dictated: true, transcriptPending: pendingAfter(myRecordings) });
      }
    },
  });

  // Preflight: what this device can do, and what will be kept.
  const [checking, setChecking] = useState(false);
  const [preflight, setPreflight] = useState<Capability | null>(null);
  const [keepChoice, setKeepChoice] = useState(true);
  const [confirm, setConfirm] = useState<'discard' | 'redo' | null>(null);

  const evidenceCount = (draft?.evidence.length ?? 0) + (draft?.recordings?.length ?? 0);
  const consentOk = draft ? recordingsAllowed(draft.consent) : false;
  const roomForAudio = evidenceCount < MAX_EVIDENCE_ITEMS;

  if (typeof navigator === 'undefined' || typeof navigator.mediaDevices?.getUserMedia !== 'function') return <>{children}</>;

  const audioPossible = (cap: Capability) => consentOk && roomForAudio && cap.canRecord;
  const usable = (cap: Capability) => cap.engine !== 'none' || audioPossible(cap);

  async function begin(cap: Capability, keep: boolean) {
    confirmed = { engine: cap.engine, keepAudio: keep };
    setPreflight(null);
    setLastTake(null);
    await d.start({ capability: cap, keepAudio: keep, locale });
  }

  async function onDictate() {
    if (d.phase !== 'idle' || checking) return;
    setConfirm(null);
    setChecking(true);
    const cap = await probeCapability(locale);
    setChecking(false);
    const keep = cap.engine === 'none' ? true : (confirmed?.keepAudio ?? true);
    const needsAsking =
      !confirmed ||
      confirmed.engine !== cap.engine ||
      cap.speechInstall === true ||
      (cap.whisperDownloadMB ?? 0) > 0 ||
      !usable(cap) ||
      (cap.freeMB !== undefined && cap.freeMB < LOW_STORAGE_MB);
    if (needsAsking) {
      setKeepChoice(keep);
      setPreflight(cap);
      return;
    }
    await begin(cap, keep && audioPossible(cap));
  }

  const busy = d.phase !== 'idle';
  const active = d.phase === 'recording' || d.phase === 'paused';
  const panelId = `${uid}-panel`;

  const micButton = compact ? (
    <button
      type="button"
      className="dict-mic"
      aria-label={s.dictateField(fieldLabel ?? '')}
      aria-expanded={preflight !== null || busy}
      aria-controls={panelId}
      aria-busy={checking || undefined}
      disabled={busy}
      onClick={() => void onDictate()}
    >
      <Icon name="mic" />
    </button>
  ) : null;

  return (
    <div className={compact ? 'dict dict-compact' : 'dict'}>
      {compact ? (
        <div className="dict-row">
          {children}
          {micButton}
        </div>
      ) : (
        children
      )}

      <div id={panelId}>
        {!compact && !busy && !preflight && !lastTake ? (
          <div className="dict-bar">
            <button type="button" className="btn btn-line" aria-busy={checking || undefined} onClick={() => void onDictate()}>
              <Icon name="mic" />
              {s.dictate}
            </button>
            {checking ? <span className="help">{s.checking}</span> : null}
          </div>
        ) : null}
        {compact && checking ? <p className="help dict-checking">{s.checking}</p> : null}

        {preflight ? (
          <Preflight
            cap={preflight}
            s={s}
            consentOk={consentOk}
            roomForAudio={roomForAudio}
            persisted={persisted}
            keep={keepChoice}
            onKeep={setKeepChoice}
            usable={usable(preflight)}
            onStart={() => void begin(preflight, preflight.engine === 'none' ? true : keepChoice && audioPossible(preflight))}
            onCancel={() => setPreflight(null)}
          />
        ) : null}

        {busy ? (
          <div className="dict-panel" role="group" aria-label={s.liveLabel}>
            <div className="dict-status">
              {d.phase === 'recording' ? <span className="dict-dot" aria-hidden="true" /> : null}
              {d.phase === 'paused' ? <Icon name="pause" small /> : null}
              <span className="dict-status-label">
                {d.phase === 'preparing'
                  ? s.preparing
                  : d.phase === 'recording'
                    ? s.recording
                    : d.phase === 'paused'
                      ? s.paused
                      : d.waiting > 0
                        ? s.finishingWaiting(d.waiting)
                        : s.finishing}
              </span>
              {d.phase !== 'preparing' ? (
                <span className="num dict-clock" aria-hidden="true">
                  {formatClock(d.elapsedMs)}
                </span>
              ) : null}
            </div>

            {d.phase === 'preparing' ? (
              <>
                {d.download === 'unknown' ? (
                  <progress className="dict-progress" aria-label={s.preparing} />
                ) : d.download !== null ? (
                  <progress className="dict-progress" max={100} value={Math.round(d.download * 100)} aria-label={s.preparing} />
                ) : null}
                {d.download !== null ? <p className="help dict-keep">{s.downloading}</p> : null}
                <div className="dict-actions">
                  <button type="button" className="btn btn-quiet" onClick={() => d.cancel()}>
                    {s.cancel}
                  </button>
                </div>
              </>
            ) : null}

            {d.phase !== 'preparing' ? (
              <LiveTranscript
                text={d.takeText}
                interim={d.interim}
                empty={confirmed?.engine === 'none' ? s.livePending : s.liveEmpty}
                label={s.liveLabel}
              />
            ) : null}

            {d.notice ? (
              <p className="dict-note">
                <Icon name="alert" small />
                <span>{s.notices[d.notice]}</span>
              </p>
            ) : null}

            {active ? (
              confirm === 'discard' ? (
                <div className="dict-confirm" role="alertdialog" aria-labelledby={`${uid}-discard`}>
                  <p id={`${uid}-discard`}>{s.discardAsk}</p>
                  <div className="dict-actions">
                    <button
                      type="button"
                      className="btn btn-line"
                      onClick={() => {
                        setConfirm(null);
                        void d.discard();
                      }}
                    >
                      {s.discardYes}
                    </button>
                    <button type="button" className="btn btn-quiet" onClick={() => setConfirm(null)}>
                      {s.cancel}
                    </button>
                  </div>
                </div>
              ) : (
                <div className="dict-actions">
                  {d.phase === 'recording' ? (
                    <button type="button" className="btn btn-quiet" onClick={() => d.pause()}>
                      <Icon name="pause" small />
                      {s.pause}
                    </button>
                  ) : (
                    <button type="button" className="btn btn-quiet" onClick={() => d.resume()}>
                      <Icon name="mic" small />
                      {s.resume}
                    </button>
                  )}
                  <button type="button" className="btn btn-line dict-stop" onClick={() => void d.stop()}>
                    <Icon name="stop" small />
                    {s.stop}
                  </button>
                  <button type="button" className="btn btn-quiet dict-discard" onClick={() => setConfirm('discard')}>
                    <Icon name="trash" small />
                    {s.discard}
                  </button>
                </div>
              )
            ) : null}
            {d.phase !== 'preparing' ? <p className="help dict-keep">{d.keepingAudio ? s.keepingAudio : s.textOnly}</p> : null}
          </div>
        ) : null}

        {d.error && !busy ? (
          <p className="qi-error dict-error" role="alert">
            <Icon name="alert" small />
            {s.errors[d.error]}
          </p>
        ) : null}
        {d.notice && !busy ? (
          <p className="dict-note" role="status">
            <Icon name="alert" small />
            <span>{s.notices[d.notice]}</span>
          </p>
        ) : null}

        {lastTake && !busy && !preflight ? (
          <div className="dict-after">
            {lastTake.text ? <p className="help">{s.review}</p> : null}
            {confirm === 'redo' ? (
              <div className="dict-confirm" role="alertdialog" aria-labelledby={`${uid}-redo`}>
                <p id={`${uid}-redo`}>
                  {lastTake.text && !valueRef.current.endsWith(lastTake.text) ? s.redoAskEdited : s.redoAsk}
                </p>
                <div className="dict-actions">
                  <button
                    type="button"
                    className="btn btn-line"
                    onClick={async () => {
                      setConfirm(null);
                      const take = lastTake;
                      setLastTake(null);
                      const current = valueRef.current;
                      if (take.text && current.endsWith(take.text)) {
                        const next = current.slice(0, current.length - take.text.length).trimEnd();
                        valueRef.current = next;
                        onChange(next, { dictated: true });
                      }
                      if (take.recordingId) await deleteRecording(take.recordingId);
                      await onDictate();
                    }}
                  >
                    {s.redoYes}
                  </button>
                  <button type="button" className="btn btn-quiet" onClick={() => setConfirm(null)}>
                    {s.cancel}
                  </button>
                </div>
              </div>
            ) : (
              <div className="dict-actions">
                <button type="button" className="btn btn-line" onClick={() => void onDictate()}>
                  <Icon name="mic" small />
                  {s.more}
                </button>
                <button type="button" className="btn btn-quiet" onClick={() => setConfirm('redo')}>
                  <Icon name="refresh" small />
                  {s.redo}
                </button>
              </div>
            )}
          </div>
        ) : null}

        {myRecordings.length > 0 ? (
          <Recordings
            items={myRecordings}
            s={s}
            labelId={`${uid}-recs`}
            onDelete={(id) => void deleteRecording(id)}
          />
        ) : null}

        <p className="sr-only" aria-live="polite">
          {d.phase === 'recording' ? s.recording : d.phase === 'paused' ? s.paused : d.phase === 'finishing' ? s.finishing : ''}
        </p>
      </div>
    </div>
  );

  async function deleteRecording(id: string) {
    await app.removeEvidence(id);
    const remaining = myRecordings.filter((e) => e.id !== id);
    app.updateDraft((dr) => ({ ...dr, evidence: dr.evidence.filter((e) => e.id !== id) }));
    if (lastTake?.recordingId === id) setLastTake((t) => (t ? { ...t, recordingId: null } : t));
    if (mainField) onChange(valueRef.current, { dictated: true, transcriptPending: pendingAfter(remaining) });
  }
}

function Preflight({
  cap,
  s,
  consentOk,
  roomForAudio,
  persisted,
  keep,
  onKeep,
  usable,
  onStart,
  onCancel,
}: {
  cap: Capability;
  s: Strings;
  consentOk: boolean;
  roomForAudio: boolean;
  persisted: boolean;
  keep: boolean;
  onKeep: (keep: boolean) => void;
  usable: boolean;
  onStart: () => void;
  onCancel: () => void;
}) {
  const id = useId();
  const startRef = useRef<HTMLButtonElement>(null);
  useEffect(() => startRef.current?.focus(), []);
  const canKeep = consentOk && roomForAudio && cap.canRecord;

  return (
    <div className="dict-preflight" role="group" aria-labelledby={`${id}-title`}>
      <p className="dict-preflight-title" id={`${id}-title`}>
        {s.preflightTitle}
      </p>
      {cap.engine === 'speech' ? (
        <p className="help">{cap.speechInstall ? s.engine.speechInstall : s.engine.speechReady}</p>
      ) : cap.engine === 'whisper' ? (
        <p className="help">
          {cap.whisperDownloadMB ? s.engine.whisperDownload(cap.whisperDownloadMB) : s.engine.whisperReady}
        </p>
      ) : (
        <p className="help">
          {s.noEngine[cap.reason ?? 'unsupported']} {usable ? s.pendingPlan : null}
        </p>
      )}

      {usable ? (
        canKeep ? (
          <>
            <p className="help">{s.keepAudio}</p>
            <p className="help">{cap.engine === 'none' ? s.voiceIdentifiesNoText : s.voiceIdentifies}</p>
            {cap.engine !== 'none' ? (
              <label className="qi-check">
                <input type="checkbox" checked={keep} onChange={(e) => onKeep(e.target.checked)} />
                <span>{s.keepToggle}</span>
              </label>
            ) : null}
          </>
        ) : (
          <p className="help">{!consentOk ? s.textOnlyNoConsent : !roomForAudio ? s.textOnlyFull : s.noRecorder}</p>
        )
      ) : (
        <p className="help dict-strong">{!consentOk ? s.unavailableNoConsent : s.unavailable}</p>
      )}

      {usable && canKeep && cap.freeMB !== undefined && cap.freeMB < LOW_STORAGE_MB ? (
        <p className="help">{s.lowStorage(minutesThatFit(cap.freeMB))}</p>
      ) : null}
      {usable && !persisted ? <p className="help">{s.notSaved}</p> : null}

      <div className="dict-actions">
        {usable ? (
          <button ref={startRef} type="button" className="btn btn-line" onClick={onStart}>
            <Icon name="mic" small />
            {s.start}
          </button>
        ) : null}
        <button ref={usable ? undefined : startRef} type="button" className="btn btn-quiet" onClick={onCancel}>
          {usable ? s.notNow : s.cancel}
        </button>
      </div>
    </div>
  );
}

/** The current take's text, scrolling with the speech unless the person scrolled up to reread. */
function LiveTranscript({ text, interim, empty, label }: { text: string; interim: string; empty: string; label: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const pinned = useRef(true);
  useLayoutEffect(() => {
    const el = ref.current;
    if (el && pinned.current) el.scrollTop = el.scrollHeight;
  }, [text, interim]);
  return (
    <div
      ref={ref}
      className="dict-live"
      tabIndex={0}
      role="log"
      aria-label={label}
      onScroll={(e) => {
        const el = e.currentTarget;
        pinned.current = el.scrollHeight - el.scrollTop - el.clientHeight < 24;
      }}
    >
      {text || interim ? (
        <p>
          {text}
          {interim ? <span className="dict-interim"> {interim}</span> : null}
        </p>
      ) : (
        <p className="dict-live-empty">{empty}</p>
      )}
    </div>
  );
}

function Recordings({
  items,
  s,
  labelId,
  onDelete,
}: {
  items: readonly DraftEvidence[];
  s: Strings;
  labelId: string;
  onDelete: (id: string) => void;
}) {
  return (
    <div className="dict-recs">
      <p className="caps ink-2" id={labelId}>
        {s.recordingsLabel}
      </p>
      <ul aria-labelledby={labelId}>
        {items.map((item, i) => (
          <RecordingRow key={item.id} item={item} n={i + 1} s={s} onDelete={() => onDelete(item.id)} />
        ))}
      </ul>
    </div>
  );
}

function RecordingRow({ item, n, s, onDelete }: { item: DraftEvidence; n: number; s: Strings; onDelete: () => void }) {
  const { readEvidence } = useApp();
  const [url, setUrl] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);
  useEffect(() => () => void (url && URL.revokeObjectURL(url)), [url]);

  async function toggle() {
    if (url) return setUrl(null);
    const bytes = await readEvidence(item.id).catch(() => null);
    if (bytes) setUrl(URL.createObjectURL(new Blob([bytes], { type: item.mimeType })));
  }

  const pending = item.recording?.transcription === 'pending';
  return (
    <li className="dict-rec">
      <div className="dict-rec-head">
        <Icon name="mic" small />
        <span className="dict-rec-name">{s.recordingN(n)}</span>
        <span className="num ink-2">{formatClock(item.recording?.durationMs ?? 0)}</span>
      </div>
      <p className="dict-rec-meta">
        {pending ? <span className="chip">{s.pending}</span> : <span className="help">{s.transcribed}</span>}
        {recoveredRecordings.has(item.id) ? <span className="help">{s.recovered}</span> : null}
      </p>
      {url ? <audio className="dict-audio" controls src={url} /> : null}
      {asking ? (
        <div className="dict-confirm" role="alertdialog" aria-label={s.removeAsk}>
          <p>{s.removeAsk}</p>
          <div className="dict-actions">
            <button type="button" className="btn btn-line" onClick={onDelete}>
              {s.removeYes}
            </button>
            <button type="button" className="btn btn-quiet" onClick={() => setAsking(false)}>
              {s.cancel}
            </button>
          </div>
        </div>
      ) : (
        <div className="dict-actions">
          <button type="button" className="btn btn-quiet" aria-expanded={url !== null} onClick={() => void toggle()}>
            {url ? s.hide : s.listen}
          </button>
          <button type="button" className="btn btn-quiet" onClick={() => setAsking(true)}>
            <Icon name="trash" small />
            {s.remove}
          </button>
        </div>
      )}
    </li>
  );
}

