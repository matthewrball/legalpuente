import { useState, type FormEvent } from 'react';
import { useApp, useStrings } from '../store';
import { ScreenHead } from '../ui/Frame';
import { Icon } from '@legalpuente/ui/Icon';
import { MAX_PIN_ATTEMPTS, WrongPinError } from '../vault';

const S = {
  es: {
    title: 'Abrir su relato guardado',
    lede: 'Escriba la clave que eligió al empezar.',
    pin: 'Clave',
    open: 'Abrir',
    opening: 'Abriendo…',
    wrong: (left: number) =>
      left === 1 ? 'Clave incorrecta. Queda 1 intento antes de borrar el borrador.' : `Clave incorrecta. Quedan ${left} intentos.`,
    erased: `Se borró el borrador después de ${MAX_PIN_ATTEMPTS} intentos. Puede empezar de nuevo.`,
    discard: 'Borrar el borrador y empezar de nuevo',
    confirmDiscard: '¿Borrar el borrador guardado? No se puede deshacer.',
    home: 'Volver al inicio',
  },
  en: {
    title: 'Open your saved account',
    lede: 'Enter the PIN you chose when you started.',
    pin: 'PIN',
    open: 'Open',
    opening: 'Opening…',
    wrong: (left: number) =>
      left === 1 ? 'Wrong PIN. 1 attempt left before the draft is erased.' : `Wrong PIN. ${left} attempts left.`,
    erased: `The draft was erased after ${MAX_PIN_ATTEMPTS} attempts. You can start again.`,
    discard: 'Erase the draft and start again',
    confirmDiscard: 'Erase the saved draft? This cannot be undone.',
    home: 'Back to start',
  },
};

export function Unlock() {
  const { unlock, wipe, show } = useApp();
  const s = useStrings(S);
  const [pin, setPin] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!pin) return;
    setBusy(true);
    setError(null);
    try {
      await unlock(pin);
    } catch (err) {
      setPin('');
      if (err instanceof WrongPinError) setError(err.attemptsLeft === 0 ? s.erased : s.wrong(err.attemptsLeft));
      else throw err;
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="screen">
      <ScreenHead title={s.title} lede={s.lede} />
      <form className="coupons" onSubmit={submit}>
        <div className="coupon coupon-body stack-gap">
          <label className="label" htmlFor="unlock-pin">
            {s.pin}
          </label>
          <input
            id="unlock-pin"
            className="field pin-field num"
            type="password"
            inputMode="numeric"
            autoComplete="off"
            value={pin}
            onChange={(e) => setPin(e.target.value)}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? 'unlock-error' : undefined}
          />
          <p id="unlock-error" className="form-error" role="alert" hidden={!error}>
            {error}
          </p>
          <button type="submit" className="btn btn-line btn-block" disabled={!pin || busy}>
            <Icon name="lock" />
            {busy ? s.opening : s.open}
          </button>
        </div>
      </form>
      <div className="home-foot">
        {confirming ? (
          <div className="confirm-row">
            <p className="lede">{s.confirmDiscard}</p>
            <div className="row-gap">
              <button type="button" className="btn btn-ghost" onClick={() => setConfirming(false)}>
                {s.home}
              </button>
              <button type="button" className="btn btn-primary" onClick={() => void wipe()}>
                <Icon name="trash" />
                {s.discard}
              </button>
            </div>
          </div>
        ) : (
          <>
            <button type="button" className="linkrow" onClick={() => show({ name: 'home' })}>
              {s.home}
              <Icon name="chevron" />
            </button>
            <button type="button" className="linkrow" onClick={() => setConfirming(true)}>
              {s.discard}
              <Icon name="chevron" />
            </button>
          </>
        )}
      </div>
    </main>
  );
}
