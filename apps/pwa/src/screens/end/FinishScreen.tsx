import { useState } from 'react';
import { ApiError } from '../../api';
import { dropChunks, recoverRecordings } from '../../dictation/recovery';
import { recordingsAllowed } from '../../evidence';
import { useApp, useStrings } from '../../store';
import {
  EvidenceConsentError,
  RecordingConsentError,
  UnfinishedRecordingError,
  evidenceAllowed,
  hasRecordings,
  hasUnfinishedRecordings,
  submitDraft,
  type SubmitProgress,
} from '../../submit';
import { Actions, ScreenHead } from '../../ui/Frame';
import { Icon, type IconName } from '@legalpuente/ui/Icon';
import { DemoNote } from './common';
import './end.css';

const point = (icon: IconName, text: string): [IconName, string] => [icon, text];

const S = {
  es: {
    title: 'Enviar su relato',
    lede: 'Después de enviarlo no podrá verlo ni cambiarlo desde este teléfono.',
    points: [
      point('key', 'Al enviar recibirá un número de confirmación. Es la única forma de añadir información a su caso más adelante.'),
      point('pencil', 'Tenga papel y lápiz a mano para anotarlo. Se muestra una sola vez y no podremos recuperarlo.'),
      point('lock', 'En cuanto llegue, este teléfono borrará su relato y sus archivos.'),
    ],
    addTitle: 'Enviar lo que añadió',
    addLede: 'Se sumará a su caso. Después de enviarlo no podrá verlo, cambiarlo ni borrarlo.',
    addPoints: [
      point('shield', 'Lo que envió antes no cambia. Nadie puede verlo desde este teléfono.'),
      point('key', 'Su número de confirmación sigue siendo el mismo.'),
      point('lock', 'En cuanto llegue, este teléfono borrará lo que escribió y sus archivos.'),
    ],
    send: 'Enviar mi relato',
    addSend: 'Enviar',
    retry: 'Intentar de nuevo',
    uploading: (done: number, total: number) => `Subiendo pruebas: ${done} de ${total}…`,
    encrypting: 'Cifrando sus datos…',
    sending: 'Enviando…',
    offline: 'Sin conexión. Lo que escribió sigue guardado. Inténtelo de nuevo.',
    failed: 'No pudimos enviarlo. Lo que escribió sigue guardado. Inténtelo de nuevo en unos minutos.',
    notFound:
      'Ya no podemos añadir información con ese número de confirmación. No se envió nada. Escriba al equipo por el medio que conozca.',
    tooMany: 'Hubo demasiados intentos con números equivocados. No se envió nada. Inténtelo de nuevo en una hora.',
    evidenceBlocked:
      'Hay archivos añadidos, pero usted no autorizó que recibamos pruebas. No se envió nada. Quite los archivos o cambie su consentimiento.',
    toEvidence: 'Ir a mis archivos',
    unsigned: 'Usted cambió su consentimiento y falta firmarlo de nuevo. No se envió nada.',
    toConsent: 'Firmar mi consentimiento',
    recordingsBlocked: (n: number) =>
      `Usted ya no autoriza guardar grabaciones de voz, pero ${n === 1 ? 'hay una grabación' : `hay ${n} grabaciones`} en su relato. No se envió nada.`,
    dropRecordings: 'Borrar las grabaciones y conservar el texto',
    reviewConsent: 'Revisar mi consentimiento',
    unfinished:
      'Una grabación de voz no terminó de guardarse. No se envió nada, porque después de enviar este teléfono lo borra todo. Intente recuperarla; si no se puede, puede descartarla y conservar el texto.',
    recoverTake: 'Recuperar la grabación',
    discardTake: 'Descartar la grabación',
    discardTakeSure: 'Sí, descartarla',
  },
  en: {
    title: 'Send your account',
    lede: 'Once it is sent, you cannot see or change it from this phone.',
    points: [
      point('key', 'When you send it you will get a confirmation number. It is the only way to add information to your case later.'),
      point('pencil', 'Have paper and a pen ready to write it down. It is shown only once and we cannot recover it.'),
      point('lock', 'As soon as it arrives, this phone erases your account and your files.'),
    ],
    addTitle: 'Send what you added',
    addLede: 'It will join your case. Once it is sent, you cannot see, change or delete it.',
    addPoints: [
      point('shield', 'What you sent before does not change. No one can see it from this phone.'),
      point('key', 'Your confirmation number stays the same.'),
      point('lock', 'As soon as it arrives, this phone erases what you wrote and your files.'),
    ],
    send: 'Send my account',
    addSend: 'Send',
    retry: 'Try again',
    uploading: (done: number, total: number) => `Uploading evidence: ${done} of ${total}…`,
    encrypting: 'Encrypting your details…',
    sending: 'Sending…',
    offline: 'No connection. What you wrote is still saved. Please try again.',
    failed: 'We could not send it. What you wrote is still saved. Please try again in a few minutes.',
    notFound:
      'We can no longer add information with that confirmation number. Nothing was sent. Contact the team through a channel you know.',
    tooMany: 'There were too many attempts with wrong numbers. Nothing was sent. Please try again in an hour.',
    evidenceBlocked:
      'Files are attached, but you did not authorize us to receive evidence. Nothing was sent. Remove the files or change your consent.',
    toEvidence: 'Go to my files',
    unsigned: 'You changed your consent and it needs to be signed again. Nothing was sent.',
    toConsent: 'Sign my consent',
    recordingsBlocked: (n: number) =>
      `You no longer allow voice recordings to be kept, but your account has ${n === 1 ? 'one recording' : `${n} recordings`}. Nothing was sent.`,
    dropRecordings: 'Delete the recordings, keep the text',
    reviewConsent: 'Review my consent',
    unfinished:
      'A voice recording did not finish saving. Nothing was sent, because this phone erases everything after sending. Try to recover it; if that fails, you can discard it and keep the text.',
    recoverTake: 'Recover the recording',
    discardTake: 'Discard the recording',
    discardTakeSure: 'Yes, discard it',
  },
};

type ErrorReason = 'offline' | 'failed' | 'notFound' | 'tooMany' | 'evidence' | 'recordings' | 'unfinished' | 'unsigned';
type Phase = { kind: 'idle' } | { kind: 'progress'; progress: SubmitProgress } | { kind: 'error'; reason: ErrorReason };

function reasonFor(error: unknown): ErrorReason {
  if (error instanceof EvidenceConsentError) return 'evidence';
  if (error instanceof RecordingConsentError) return 'recordings';
  if (error instanceof UnfinishedRecordingError) return 'unfinished';
  if (error instanceof ApiError) {
    if (error.status === 404) return 'notFound';
    if (error.status === 429) return 'tooMany';
    return error.status >= 500 ? 'offline' : 'failed';
  }
  return !navigator.onLine || error instanceof TypeError ? 'offline' : 'failed';
}

export function FinishScreen() {
  const app = useApp();
  const { draft, show, readEvidence, goTo } = app;
  const s = useStrings(S);
  const [phase, setPhase] = useState<Phase>({ kind: 'idle' });
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  if (!draft) return null;

  const addition = draft.addition === true;
  const busy = phase.kind === 'progress';

  async function send() {
    if (!draft || busy) return;
    // Checked before any upload: nothing leaves without a current signature and consent.
    if (!draft.consentSignature?.signedAt) {
      setPhase({ kind: 'error', reason: 'unsigned' });
      return;
    }
    if (draft.evidence.length > 0 && !evidenceAllowed(draft)) {
      setPhase({ kind: 'error', reason: 'evidence' });
      return;
    }
    if (hasRecordings(draft) && !recordingsAllowed(draft.consent)) {
      setPhase({ kind: 'error', reason: 'recordings' });
      return;
    }
    if (hasUnfinishedRecordings(draft)) {
      setPhase({ kind: 'error', reason: 'unfinished' });
      return;
    }
    if (!navigator.onLine) {
      setPhase({ kind: 'error', reason: 'offline' });
      return;
    }
    let receipt;
    try {
      receipt = await submitDraft(draft, readEvidence, (progress) => setPhase({ kind: 'progress', progress }));
    } catch (error) {
      setPhase({ kind: 'error', reason: reasonFor(error) });
      return;
    }
    const { confirmationNumber } = draft;
    // wipe() returns to home, so the receipt is shown after it. The number lives only in memory from here on.
    await app.wipe();
    show({ name: 'receipt', receipt, confirmationNumber, addition });
  }

  /** Removes every voice recording (and unfinished takes) from the draft and this phone; typed text stays. */
  async function discardRecordings() {
    if (!draft) return;
    const recorded = draft.evidence.filter((item) => item.recording);
    for (const item of recorded) await app.removeEvidence(item.id).catch(() => undefined);
    for (const open of draft.recordings ?? []) await dropChunks(open, app.removeEvidence);
    const questions = new Set(recorded.map((item) => item.recording!.questionId));
    app.updateDraft((d) => {
      const answers = { ...d.answers };
      for (const id of questions) {
        const answer = answers[id];
        if (answer?.kind !== 'text' || !answer.transcriptPending) continue;
        const { transcriptPending: _pending, ...kept } = answer;
        if (kept.text.trim()) answers[id] = kept;
        else delete answers[id];
      }
      return { ...d, answers, evidence: d.evidence.filter((item) => !item.recording), recordings: [] };
    });
    setPhase({ kind: 'idle' });
  }

  /** Tries again to join the unfinished takes into files; what still fails stays listed. */
  async function recoverTakes() {
    if (!draft) return;
    await recoverRecordings(draft.recordings ?? [], {
      read: readEvidence,
      put: app.putEvidence,
      remove: app.removeEvidence,
      updateDraft: app.updateDraft,
    });
    setPhase({ kind: 'idle' });
  }

  /** Drops the unfinished takes (their chunks too) after an explicit second tap; typed text stays. */
  async function discardTakes() {
    if (!draft) return;
    if (!confirmDiscard) {
      setConfirmDiscard(true);
      return;
    }
    for (const open of draft.recordings ?? []) await dropChunks(open, app.removeEvidence);
    app.updateDraft((d) => ({ ...d, recordings: [] }));
    setConfirmDiscard(false);
    setPhase({ kind: 'idle' });
  }

  let status = '';
  if (phase.kind === 'progress') {
    const { phase: step, done, total } = phase.progress;
    status = step === 'uploading' ? s.uploading(done + 1, total) : step === 'encrypting' ? s.encrypting : s.sending;
  }
  const points = addition ? s.addPoints : s.points;
  const retryable = phase.kind === 'error' && (phase.reason === 'offline' || phase.reason === 'failed');

  return (
    <div className="screen end">
      <ScreenHead title={addition ? s.addTitle : s.title} lede={addition ? s.addLede : s.lede} small />
      <div className="coupons">
        <section className="coupon">
          <div className="coupon-body">
            <ul className="points end-points">
              {points.map(([icon, text]) => (
                <li key={text}>
                  <Icon name={icon} small />
                  <span>{text}</span>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <div className="end-live" role="status" aria-live="polite">
          {status ? (
            <p className="note">
              <span className="end-spinner end-spinner-navy" aria-hidden="true" />
              {status}
            </p>
          ) : null}
        </div>
        <div role="alert">
          {phase.kind === 'error' ? (
            <div className="end-alert">
              <Icon name="alert" small />
              <span>
                {phase.reason === 'evidence'
                  ? s.evidenceBlocked
                  : phase.reason === 'recordings'
                    ? s.recordingsBlocked(draft.evidence.filter((item) => item.recording).length)
                    : phase.reason === 'unsigned'
                      ? s.unsigned
                      : s[phase.reason]}
              </span>
              {phase.reason === 'unfinished' ? (
                <>
                  <button type="button" className="btn btn-quiet end-alert-dismiss" onClick={() => void recoverTakes()}>
                    {s.recoverTake}
                  </button>
                  <button type="button" className="btn btn-quiet end-alert-dismiss" onClick={() => void discardTakes()}>
                    {confirmDiscard ? s.discardTakeSure : s.discardTake}
                  </button>
                </>
              ) : null}
              {phase.reason === 'recordings' ? (
                <>
                  <button type="button" className="btn btn-quiet end-alert-dismiss" onClick={() => void discardRecordings()}>
                    {s.dropRecordings}
                  </button>
                  <button
                    type="button"
                    className="btn btn-quiet end-alert-dismiss"
                    onClick={() => {
                      goTo('consent');
                      show({ name: 'flow' });
                    }}
                  >
                    {s.reviewConsent}
                  </button>
                </>
              ) : null}
              {phase.reason === 'evidence' || phase.reason === 'unsigned' ? (
                <button
                  type="button"
                  className="btn btn-quiet end-alert-dismiss"
                  onClick={() => {
                    goTo(phase.reason === 'evidence' ? 'evidence' : 'consent');
                    show({ name: 'flow' });
                  }}
                >
                  {phase.reason === 'evidence' ? s.toEvidence : s.toConsent}
                </button>
              ) : null}
            </div>
          ) : null}
        </div>
        <DemoNote />
      </div>
      <Actions
        onBack={busy ? undefined : () => show({ name: 'flow' })}
        onNext={send}
        nextLabel={retryable ? s.retry : addition ? s.addSend : s.send}
        busy={busy}
      />
    </div>
  );
}
