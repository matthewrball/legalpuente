import { tr } from '@legalpuente/schema';
import { useState, type FormEvent } from 'react';
import { instrumentFor, questionCount } from '../../draft';
import { useApp, useStrings } from '../../store';
import { Actions, ScreenHead } from '../../ui/Frame';
import { Icon } from '@legalpuente/ui/Icon';
import { DemoBanner } from '../../ui/DemoBanner';
import { ROUTE_CODE } from '../../ui/routes';

const MIN_PIN = 6;

const S = {
  es: {
    title: 'Antes de empezar',
    count: (n: number) => `${n} preguntas`,
    points: [
      'Todas las preguntas se pueden saltar. «No sé», «No recuerdo» y «Prefiero no responder» siempre valen.',
      'Puede detenerse cuando quiera y volver después.',
      'El botón rojo «Salir» cierra esta pantalla al instante.',
      'Distinga lo que vivió o vio usted de lo que le contaron otras personas.',
    ],
    protectTitle: 'Guardar su avance en este teléfono',
    protectHelp:
      'Elija una clave de al menos 6 números. Su relato se guarda cifrado; sin la clave nadie puede abrirlo desde la aplicación. Después de 10 intentos fallidos se borra.',
    pin: 'Clave nueva',
    pinAgain: 'Repita la clave',
    tooShort: `Use al menos ${MIN_PIN} números.`,
    mismatch: 'Las claves no coinciden.',
    save: 'Guardar con esta clave',
    saving: 'Guardando…',
    saved: 'Su avance se guarda cifrado en este teléfono.',
    noSave: 'No guardar',
    noSaveHelp: 'Si cierra la aplicación, se perderá lo que escribió.',
  },
  en: {
    title: 'Before you start',
    count: (n: number) => `${n} questions`,
    points: [
      'Every question can be skipped. "I don’t know", "I don’t remember" and "I prefer not to answer" are always valid.',
      'You can stop at any time and come back later.',
      'The red "Exit" button closes this screen immediately.',
      'Separate what you lived or saw yourself from what other people told you.',
    ],
    protectTitle: 'Save your progress on this phone',
    protectHelp:
      'Choose a PIN of at least 6 digits. Your account is stored encrypted; without the PIN nobody can open it from the app. After 10 failed attempts it is erased.',
    pin: 'New PIN',
    pinAgain: 'Repeat the PIN',
    tooShort: `Use at least ${MIN_PIN} digits.`,
    mismatch: 'The PINs do not match.',
    save: 'Save with this PIN',
    saving: 'Saving…',
    saved: 'Your progress is saved encrypted on this phone.',
    noSave: 'Don’t save',
    noSaveHelp: 'If you close the app, what you wrote will be lost.',
  },
};

export function Intro() {
  const { locale, draft, steps, persisted, protectDraft, next, back } = useApp();
  const s = useStrings(S);
  const [pin, setPin] = useState('');
  const [pinAgain, setPinAgain] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  if (!draft) return null;
  const instrument = instrumentFor(draft);

  async function save(e: FormEvent) {
    e.preventDefault();
    if (!/^\d+$/.test(pin) || pin.length < MIN_PIN) return setError(s.tooShort);
    if (pin !== pinAgain) return setError(s.mismatch);
    setError(null);
    setBusy(true);
    try {
      await protectDraft(pin);
      next();
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="screen">
      <ScreenHead title={s.title} />
      <DemoBanner />
      <div className="coupons">
        <section className="coupon coupon-body" aria-labelledby="intro-instrument">
          <div className="coupon-head">
            <span className="caps carbon">{ROUTE_CODE[instrument.id]}</span>
            <span className="caps ink-2 num">{s.count(questionCount(steps))}</span>
          </div>
          <div className="perf" aria-hidden="true" />
          <h2 id="intro-instrument" className="coupon-title">
            {tr(instrument.title, locale)}
          </h2>
          <p className="help">{tr(instrument.summary, locale)}</p>
          <ul className="points">
            {s.points.map((p) => (
              <li key={p}>
                <Icon name="check" small />
                <span>{p}</span>
              </li>
            ))}
          </ul>
        </section>

        <section className="coupon coupon-body" aria-labelledby="intro-protect">
          <h2 id="intro-protect" className="coupon-title">
            <Icon name="lock" />
            {s.protectTitle}
          </h2>
          {persisted ? (
            <p className="help">{s.saved}</p>
          ) : (
            <form className="stack-gap" onSubmit={save}>
              <p className="help">{s.protectHelp}</p>
              <div className="two-col">
                <div>
                  <label className="label" htmlFor="pin-new">
                    {s.pin}
                  </label>
                  <input
                    id="pin-new"
                    className="field num"
                    type="password"
                    inputMode="numeric"
                    autoComplete="new-password"
                    value={pin}
                    onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))}
                  />
                </div>
                <div>
                  <label className="label" htmlFor="pin-again">
                    {s.pinAgain}
                  </label>
                  <input
                    id="pin-again"
                    className="field num"
                    type="password"
                    inputMode="numeric"
                    autoComplete="new-password"
                    value={pinAgain}
                    onChange={(e) => setPinAgain(e.target.value.replace(/\D/g, ''))}
                  />
                </div>
              </div>
              <p className="form-error" role="alert" hidden={!error}>
                {error}
              </p>
              <button type="submit" className="btn btn-line btn-block" disabled={busy || !pin}>
                {busy ? s.saving : s.save}
              </button>
              <p className="help small">
                <strong>{s.noSave}:</strong> {s.noSaveHelp}
              </p>
            </form>
          )}
        </section>
      </div>
      <Actions onBack={back} onNext={next} nextLabel={persisted ? undefined : s.noSave} />
    </main>
  );
}
