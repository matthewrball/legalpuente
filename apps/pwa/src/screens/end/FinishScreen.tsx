import { useState } from 'react';
import { ApiError } from '../../api';
import { newSecretPhrase, normalizeSecret } from '../../secret';
import { useApp, useStrings } from '../../store';
import { EvidenceConsentError, evidenceAllowed, submitDraft, type SubmitProgress } from '../../submit';
import { Actions, ScreenHead } from '../../ui/Frame';
import { Icon } from '@legalpuente/ui/Icon';
import { CopyButton, DemoNote, subscribePush } from './common';
import './end.css';

const S = {
  es: {
    title: 'Guarde su frase secreta',
    lede: 'Con esta frase y el código de caso que recibirá al enviar podrá ver cómo va su caso. Solo usted la tendrá.',
    phraseLabel: 'Frase secreta',
    copyWhat: 'frase secreta',
    howTo:
      'Escriba las 5 palabras en papel, en este orden, y guárdelo en un lugar seguro. Si la copia, péguela donde nadie más pueda verla.',
    lost: 'Si pierde la frase, no podremos recuperarla.',
    saved: 'Ya guardé mi frase',
    send: 'Enviar mi relato',
    retry: 'Intentar de nuevo',
    subscribing: 'Preparando avisos…',
    uploading: (done: number, total: number) => `Subiendo pruebas: ${done} de ${total}…`,
    encrypting: 'Cifrando sus datos…',
    sending: 'Enviando su relato…',
    offline: 'Sin conexión. Su relato sigue guardado. Inténtelo de nuevo.',
    failed: 'No pudimos enviar su relato. Su relato sigue guardado. Inténtelo de nuevo en unos minutos.',
    evidenceBlocked:
      'Hay archivos añadidos, pero usted no autorizó que recibamos pruebas. No se envió nada. Quite los archivos o cambie su consentimiento.',
    toEvidence: 'Ir a mis archivos',
    unsigned: 'Usted cambió su consentimiento y falta firmarlo de nuevo. No se envió nada.',
    toConsent: 'Firmar mi consentimiento',
  },
  en: {
    title: 'Keep your secret phrase',
    lede: 'With this phrase and the case code you will get after sending, you can check on your case. Only you will have it.',
    phraseLabel: 'Secret phrase',
    copyWhat: 'secret phrase',
    howTo:
      'Write the 5 words on paper, in this order, and keep it somewhere safe. If you copy it, paste it where no one else can see it.',
    lost: 'If you lose the phrase, we cannot recover it.',
    saved: 'I have saved my phrase',
    send: 'Send my account',
    retry: 'Try again',
    subscribing: 'Setting up notifications…',
    uploading: (done: number, total: number) => `Uploading evidence: ${done} of ${total}…`,
    encrypting: 'Encrypting your details…',
    sending: 'Sending your account…',
    offline: 'No connection. Your account is still saved. Please try again.',
    failed: 'We could not send your account. It is still saved. Please try again in a few minutes.',
    evidenceBlocked:
      'Files are attached, but you did not authorize us to receive evidence. Nothing was sent. Remove the files or change your consent.',
    toEvidence: 'Go to my files',
    unsigned: 'You changed your consent and it needs to be signed again. Nothing was sent.',
    toConsent: 'Sign my consent',
  },
};

type Phase =
  | { kind: 'idle' }
  | { kind: 'push' }
  | { kind: 'progress'; progress: SubmitProgress }
  | { kind: 'error'; reason: 'offline' | 'failed' | 'evidence' | 'unsigned' };

export function FinishScreen() {
  const app = useApp();
  const { draft, locale, show, readEvidence, goTo } = app;
  const s = useStrings(S);
  // Generated once per visit; switching language does not change it.
  const [words] = useState(() => newSecretPhrase(locale));
  const [saved, setSaved] = useState(false);
  const [phase, setPhase] = useState<Phase>({ kind: 'idle' });
  if (!draft) return null;

  const busy = phase.kind === 'push' || phase.kind === 'progress';

  async function send() {
    if (!draft || busy) return;
    // Checked before push subscription or any upload: nothing leaves without a current signature and consent.
    if (!draft.consentSignature?.signedAt) {
      setPhase({ kind: 'error', reason: 'unsigned' });
      return;
    }
    if (draft.evidence.length > 0 && !evidenceAllowed(draft)) {
      setPhase({ kind: 'error', reason: 'evidence' });
      return;
    }
    if (!navigator.onLine) {
      setPhase({ kind: 'error', reason: 'offline' });
      return;
    }
    let receipt;
    try {
      let push: PushSubscriptionJSON | undefined;
      if (draft.contactChannels.includes('push')) {
        setPhase({ kind: 'push' });
        push = await subscribePush();
      }
      receipt = await submitDraft(draft, normalizeSecret(words.join(' ')), push, readEvidence, (progress) =>
        setPhase({ kind: 'progress', progress }),
      );
    } catch (error) {
      const offline = !navigator.onLine || error instanceof TypeError || (error instanceof ApiError && error.status >= 500);
      setPhase({ kind: 'error', reason: error instanceof EvidenceConsentError ? 'evidence' : offline ? 'offline' : 'failed' });
      return;
    }
    // wipe() returns to home, so the receipt is shown after it.
    await app.wipe();
    show({ name: 'receipt', receipt, phrase: words });
  }

  let status = '';
  if (phase.kind === 'push') status = s.subscribing;
  else if (phase.kind === 'progress') {
    const { phase: step, done, total } = phase.progress;
    status = step === 'uploading' ? s.uploading(done + 1, total) : step === 'encrypting' ? s.encrypting : s.sending;
  }

  return (
    <div className="screen end">
      <ScreenHead title={s.title} lede={s.lede} small />
      <div className="coupons">
        <section className="coupon" aria-labelledby="finish-phrase">
          <div className="coupon-body">
            <h2 id="finish-phrase" className="caps ink-2">
              {s.phraseLabel}
            </h2>
            <ol className="end-words" lang={locale}>
              {words.map((word, i) => (
                <li key={i}>
                  <span className="end-word-n num" aria-hidden="true">
                    {i + 1}
                  </span>
                  <span className="end-word carbon">{word}</span>
                </li>
              ))}
            </ol>
            <CopyButton text={words.join(' ')} what={s.copyWhat} />
            <div className="perf" aria-hidden="true" />
            <p className="help">{s.howTo}</p>
            <p className="end-assure">
              <Icon name="alert" small />
              <span>{s.lost}</span>
            </p>
            <label className="option end-confirm" data-checked={saved}>
              <input type="checkbox" checked={saved} disabled={busy} onChange={(e) => setSaved(e.target.checked)} />
              <span className="end-opt-title">{s.saved}</span>
            </label>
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
                  : phase.reason === 'unsigned'
                    ? s.unsigned
                    : phase.reason === 'offline'
                      ? s.offline
                      : s.failed}
              </span>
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
        nextLabel={phase.kind === 'error' && (phase.reason === 'offline' || phase.reason === 'failed') ? s.retry : s.send}
        nextDisabled={!saved}
        busy={busy}
      />
    </div>
  );
}
