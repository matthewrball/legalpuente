import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { ApiError, api } from '../../api';
import { looksLikeCaseCode, normalizeConfirmationNumber } from '../../secret';
import { useApp, useStrings } from '../../store';
import { ScreenHead } from '../../ui/Frame';
import { Icon } from '@legalpuente/ui/Icon';
import { CategoryPicks } from '../Home';
import { DemoNote } from './common';
import './end.css';

const S = {
  es: {
    title: 'Añadir información a un caso que ya envió',
    lede: 'Use el número de confirmación que recibió al enviar su relato.',
    canTitle: 'Puede',
    can: [
      'Contar algo nuevo, o algo que recordó después.',
      'Completar o corregir lo que dijo. Quedará junto a su caso como información añadida.',
      'Enviar pruebas: fotos, documentos, audios.',
    ],
    cannotTitle: 'No puede',
    cannot: [
      'Ver lo que envió antes.',
      'Cambiar ni borrar nada de lo que ya envió.',
      'Ver cómo va su caso. Para eso, escriba al equipo.',
    ],
    number: 'Número de confirmación',
    numberHelp: '16 letras y números. No importan las mayúsculas, los espacios ni los guiones.',
    check: 'Comprobar',
    checking: 'Comprobando…',
    home: 'Inicio',
    missing: 'Escriba su número de confirmación.',
    caseCode: 'Esa es la referencia del caso (empieza con LP). Escriba el número de confirmación, de 16 letras y números.',
    malformed: 'El número de confirmación tiene 16 letras y números. Revise que esté completo.',
    notFound: 'Ese número no corresponde a ningún caso. Revise que esté bien escrito.',
    tooMany: 'Hubo demasiados intentos con números equivocados. Por seguridad, espere una hora e inténtelo de nuevo.',
    offline: 'Sin conexión. Revise su internet e inténtelo de nuevo.',
    failed: 'No pudimos comprobar el número. Inténtelo de nuevo en unos minutos.',
    valid: 'Número correcto',
    change: 'Usar otro número',
    pickTitle: '¿Sobre qué quiere añadir información?',
    pickLede: 'Puede ser el mismo tema de antes u otro. Todas las preguntas se pueden saltar.',
  },
  en: {
    title: 'Add information to a case you already sent',
    lede: 'Use the confirmation number you got when you sent your account.',
    canTitle: 'You can',
    can: [
      'Tell us something new, or something you remembered later.',
      'Complete or correct what you said. It is kept with your case as added information.',
      'Send evidence: photos, documents, audio.',
    ],
    cannotTitle: 'You cannot',
    cannot: [
      'See what you sent before.',
      'Change or delete anything you already sent.',
      'See how your case is going. For that, write to the team.',
    ],
    number: 'Confirmation number',
    numberHelp: '16 letters and numbers. Capitals, spaces and dashes do not matter.',
    check: 'Check',
    checking: 'Checking…',
    home: 'Home',
    missing: 'Enter your confirmation number.',
    caseCode: 'That is the case reference (it starts with LP). Enter the confirmation number, 16 letters and numbers.',
    malformed: 'The confirmation number has 16 letters and numbers. Check that it is complete.',
    notFound: 'That number does not match any case. Check that it is written correctly.',
    tooMany: 'There were too many attempts with wrong numbers. For safety, wait an hour and try again.',
    offline: 'No connection. Check your internet and try again.',
    failed: 'We could not check the number. Please try again in a few minutes.',
    valid: 'Number accepted',
    change: 'Use another number',
    pickTitle: 'What do you want to add information about?',
    pickLede: 'It can be the same topic as before or another one. Every question can be skipped.',
  },
};

type Problem = 'missing' | 'caseCode' | 'malformed' | 'notFound' | 'tooMany' | 'offline' | 'failed';
type State = { kind: 'entering' } | { kind: 'checking' } | { kind: 'problem'; problem: Problem } | { kind: 'valid'; number: string };

/** Problems with what was typed are shown on the field; the rest as an alert. */
const FIELD_PROBLEMS: readonly Problem[] = ['missing', 'caseCode', 'malformed', 'notFound'];

export function AddScreen() {
  const { show, startDraft } = useApp();
  const s = useStrings(S);
  const id = useId();
  const [text, setText] = useState('');
  const [state, setState] = useState<State>({ kind: 'entering' });
  const pickHeading = useRef<HTMLHeadingElement>(null);
  const input = useRef<HTMLInputElement>(null);

  // Opened from the bottom of Home: start at the explanation, not mid-page.
  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, []);

  useEffect(() => {
    if (state.kind !== 'valid') return;
    pickHeading.current?.focus({ preventScroll: true });
    pickHeading.current?.scrollIntoView({ block: 'start' });
  }, [state.kind]);

  const checking = state.kind === 'checking';
  const fieldProblem = state.kind === 'problem' && FIELD_PROBLEMS.includes(state.problem) ? state.problem : null;
  const alertProblem = state.kind === 'problem' && !fieldProblem ? state.problem : null;

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (checking) return;
    const fail = (problem: Problem) => {
      setState({ kind: 'problem', problem });
      if (FIELD_PROBLEMS.includes(problem)) input.current?.focus();
    };
    if (!text.trim()) return fail('missing');
    if (looksLikeCaseCode(text)) return fail('caseCode');
    const number = normalizeConfirmationNumber(text);
    if (!number) return fail('malformed');
    if (!navigator.onLine && api.mode === 'http') return fail('offline');
    setState({ kind: 'checking' });
    try {
      if (await api.checkConfirmation(number)) {
        setText(number);
        setState({ kind: 'valid', number });
      } else fail('notFound');
    } catch (error) {
      fail(
        error instanceof ApiError
          ? error.status === 429
            ? 'tooMany'
            : 'failed'
          : !navigator.onLine || error instanceof TypeError
            ? 'offline'
            : 'failed',
      );
    }
  }

  return (
    <div className="screen end">
      <ScreenHead title={s.title} lede={s.lede} small />
      <div className="coupons">
        <section className="coupon">
          <div className="coupon-body end-scope">
            <div>
              <h2 className="end-opt-title">{s.canTitle}</h2>
              <ul className="points">
                {s.can.map((line) => (
                  <li key={line}>
                    <Icon name="plus" small />
                    <span>{line}</span>
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <h2 className="end-opt-title">{s.cannotTitle}</h2>
              <ul className="points">
                {s.cannot.map((line) => (
                  <li key={line}>
                    <Icon name="close" small />
                    <span>{line}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>

        {state.kind === 'valid' ? (
          <section className="coupon">
            <div className="coupon-body end-valid">
              <p className="end-status">
                <Icon name="check" small />
                <span>{s.valid}</span>
              </p>
              <p className="end-number-sm carbon num">{state.number}</p>
              <button
                type="button"
                className="btn btn-quiet"
                onClick={() => {
                  setText('');
                  setState({ kind: 'entering' });
                }}
              >
                {s.change}
              </button>
            </div>
          </section>
        ) : (
          <form id={`${id}-form`} className="coupon" noValidate onSubmit={submit}>
            <div className="coupon-body end-fields">
              <div className="end-field">
                <label className="label" htmlFor={`${id}-number`}>
                  {s.number}
                </label>
                <p id={`${id}-help`} className="help end-help">
                  {s.numberHelp}
                </p>
                <input
                  ref={input}
                  id={`${id}-number`}
                  className="field end-code-input num"
                  type="text"
                  autoComplete="off"
                  autoCapitalize="characters"
                  autoCorrect="off"
                  spellCheck={false}
                  maxLength={40}
                  placeholder="XXXX-XXXX-XXXX-XXXX"
                  value={text}
                  aria-invalid={fieldProblem ? true : undefined}
                  aria-describedby={`${id}-help${fieldProblem ? ` ${id}-error` : ''}`}
                  onChange={(e) => setText(e.target.value)}
                />
                {fieldProblem ? (
                  <p id={`${id}-error`} className="end-error">
                    <Icon name="alert" small />
                    {s[fieldProblem]}
                  </p>
                ) : null}
              </div>
            </div>
          </form>
        )}

        <div role="status" aria-live="polite" className="end-live">
          {checking ? (
            <p className="note">
              <span className="end-spinner end-spinner-navy" aria-hidden="true" />
              {s.checking}
            </p>
          ) : null}
        </div>
        <div role="alert">
          {alertProblem ? (
            <p className="end-alert">
              <Icon name="alert" small />
              <span>{s[alertProblem]}</span>
            </p>
          ) : null}
        </div>
        <DemoNote />
      </div>

      {state.kind === 'valid' ? (
        <>
          <div className="screen-head end-pick-head">
            <h2 className="title-sm" ref={pickHeading} tabIndex={-1}>
              {s.pickTitle}
            </h2>
            <p className="lede">{s.pickLede}</p>
          </div>
          <CategoryPicks label={s.pickTitle} onStart={(categoryId) => startDraft(categoryId, state.number)} />
          <div className="actions">
            <button type="button" className="btn btn-ghost" onClick={() => show({ name: 'home' })}>
              <Icon name="back" />
              {s.home}
            </button>
          </div>
        </>
      ) : (
        <div className="actions">
          <button type="button" className="btn btn-ghost" onClick={() => show({ name: 'home' })}>
            <Icon name="back" />
            {s.home}
          </button>
          <button
            type="submit"
            form={`${id}-form`}
            className="btn btn-primary"
            disabled={checking}
            aria-busy={checking || undefined}
          >
            {checking ? s.checking : s.check}
            <Icon name="arrow" />
          </button>
        </div>
      )}
    </div>
  );
}
