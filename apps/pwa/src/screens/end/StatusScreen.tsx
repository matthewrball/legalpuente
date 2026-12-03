import type { CaseStatus, CaseStatusValue } from '@legalpuente/schema';
import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { ApiError, api } from '../../api';
import { normalizeCaseCode, normalizeSecret } from '../../secret';
import { useApp, useStrings } from '../../store';
import { ScreenHead } from '../../ui/Frame';
import { Icon } from '@legalpuente/ui/Icon';
import { DemoNote, formatDate } from './common';
import './end.css';

type StatusCopy = Record<CaseStatusValue, { label: string; detail: string }>;

const STATUS_ES: StatusCopy = {
  received: { label: 'Recibido — en espera de revisión', detail: 'Su relato llegó bien. Pronto empezará la revisión.' },
  in_review: { label: 'En revisión', detail: 'El equipo está leyendo su relato.' },
  needs_information: {
    label: 'Necesitamos más información',
    detail: 'Lea los mensajes de abajo. Puede responder por el medio que eligió.',
  },
  accepted: { label: 'Aceptado', detail: 'Su caso será documentado por el equipo.' },
  report_in_preparation: { label: 'Informe en preparación', detail: 'Su caso se está incluyendo en un informe.' },
  report_published: { label: 'Informe publicado', detail: 'El informe que incluye su caso ya se publicó.' },
  closed: { label: 'Cerrado', detail: 'El equipo terminó de trabajar en este caso.' },
};

const STATUS_EN: StatusCopy = {
  received: { label: 'Received — waiting for review', detail: 'Your account arrived safely. Review will start soon.' },
  in_review: { label: 'Under review', detail: 'The team is reading your account.' },
  needs_information: {
    label: 'We need more information',
    detail: 'Read the messages below. You can reply through the channel you chose.',
  },
  accepted: { label: 'Accepted', detail: 'The team will document your case.' },
  report_in_preparation: { label: 'Report in preparation', detail: 'Your case is being included in a report.' },
  report_published: { label: 'Report published', detail: 'The report that includes your case has been published.' },
  closed: { label: 'Closed', detail: 'The team has finished working on this case.' },
};

const S = {
  es: {
    title: 'Estado de mi caso',
    lede: 'Escriba el código de caso y la frase secreta que recibió al enviar su relato.',
    code: 'Código de caso',
    codePlaceholder: 'LP-XXXX-XXXX',
    phrase: 'Frase secreta',
    phraseHelp: 'Las 5 palabras, en orden. No importan las mayúsculas ni los acentos.',
    missingCode: 'Escriba su código de caso.',
    missingPhrase: 'Escriba su frase secreta.',
    check: 'Consultar',
    checking: 'Consultando…',
    home: 'Inicio',
    notFound: 'No encontramos un caso con ese código y frase. Revise que estén bien escritos.',
    offline: 'Sin conexión. Revise su internet e inténtelo de nuevo.',
    tooMany: 'Demasiados intentos. Espere unos minutos e inténtelo de nuevo.',
    failed: 'No pudimos consultar su caso. Inténtelo de nuevo en unos minutos.',
    caseLabel: 'Caso',
    updated: 'Actualizado',
    messages: 'Mensajes del equipo',
    noMessages: 'Todavía no hay mensajes del equipo.',
    statuses: STATUS_ES,
    demoLabel: 'Simulación — nadie lo revisará',
    demoDetail: 'Simulación: nadie ha recibido este relato ni responderá.',
  },
  en: {
    title: 'My case status',
    lede: 'Enter the case code and the secret phrase you got when you sent your account.',
    code: 'Case code',
    codePlaceholder: 'LP-XXXX-XXXX',
    phrase: 'Secret phrase',
    phraseHelp: 'The 5 words, in order. Capitals and accents do not matter.',
    missingCode: 'Enter your case code.',
    missingPhrase: 'Enter your secret phrase.',
    check: 'Check',
    checking: 'Checking…',
    home: 'Home',
    notFound: 'We could not find a case with that code and phrase. Check that they are written correctly.',
    offline: 'No connection. Check your internet and try again.',
    tooMany: 'Too many attempts. Wait a few minutes and try again.',
    failed: 'We could not check your case. Please try again in a few minutes.',
    caseLabel: 'Case',
    updated: 'Updated',
    messages: 'Messages from the team',
    noMessages: 'No messages from the team yet.',
    statuses: STATUS_EN,
    demoLabel: 'Simulation — no one will review it',
    demoDetail: 'Simulation: no one has received this account or will reply.',
  },
};

type Result =
  | { kind: 'idle' }
  | { kind: 'loading' }
  | { kind: 'found'; status: CaseStatus }
  | { kind: 'error'; message: 'notFound' | 'offline' | 'tooMany' | 'failed' };

export function StatusScreen() {
  const { show, locale } = useApp();
  const s = useStrings(S);
  const id = useId();
  const [code, setCode] = useState('');
  const [phrase, setPhrase] = useState('');
  const [touched, setTouched] = useState(false);
  const [result, setResult] = useState<Result>({ kind: 'idle' });
  const resultHeading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    if (result.kind === 'found') resultHeading.current?.focus();
  }, [result]);

  const codeMissing = touched && !code.trim();
  const phraseMissing = touched && !normalizeSecret(phrase);
  const loading = result.kind === 'loading';

  async function submit(event: FormEvent) {
    event.preventDefault();
    setTouched(true);
    const caseCode = normalizeCaseCode(code);
    const secret = normalizeSecret(phrase);
    if (!code.trim() || !secret) {
      document.getElementById(!code.trim() ? `${id}-code` : `${id}-phrase`)?.focus();
      return;
    }
    if (!navigator.onLine && api.mode === 'http') {
      setResult({ kind: 'error', message: 'offline' });
      return;
    }
    setResult({ kind: 'loading' });
    try {
      const status = await api.status(caseCode, secret);
      setResult(status ? { kind: 'found', status } : { kind: 'error', message: 'notFound' });
      if (status) setCode(caseCode);
    } catch (error) {
      const message =
        error instanceof ApiError
          ? error.status === 429
            ? 'tooMany'
            : 'failed'
          : !navigator.onLine || error instanceof TypeError
            ? 'offline'
            : 'failed';
      setResult({ kind: 'error', message });
    }
  }

  return (
    <div className="screen end">
      <ScreenHead title={s.title} lede={s.lede} small />
      <div className="coupons">
        <form id={`${id}-form`} className="coupon" noValidate onSubmit={submit}>
          <div className="coupon-body end-fields">
            <div className="end-field">
              <label className="label" htmlFor={`${id}-code`}>
                {s.code}
              </label>
              <input
                id={`${id}-code`}
                className="field end-code-input num"
                type="text"
                autoComplete="off"
                autoCapitalize="characters"
                autoCorrect="off"
                spellCheck={false}
                placeholder={s.codePlaceholder}
                value={code}
                aria-invalid={codeMissing || undefined}
                aria-describedby={codeMissing ? `${id}-code-error` : undefined}
                onChange={(e) => setCode(e.target.value)}
              />
              {codeMissing ? (
                <p id={`${id}-code-error`} className="end-error">
                  <Icon name="alert" small />
                  {s.missingCode}
                </p>
              ) : null}
            </div>
            <div className="end-field">
              <label className="label" htmlFor={`${id}-phrase`}>
                {s.phrase}
              </label>
              <p id={`${id}-phrase-help`} className="help end-help">
                {s.phraseHelp}
              </p>
              <input
                id={`${id}-phrase`}
                className="field"
                type="text"
                autoComplete="off"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                value={phrase}
                aria-invalid={phraseMissing || undefined}
                aria-describedby={`${id}-phrase-help${phraseMissing ? ` ${id}-phrase-error` : ''}`}
                onChange={(e) => setPhrase(e.target.value)}
              />
              {phraseMissing ? (
                <p id={`${id}-phrase-error`} className="end-error">
                  <Icon name="alert" small />
                  {s.missingPhrase}
                </p>
              ) : null}
            </div>
          </div>
        </form>

        <div role="status" aria-live="polite" className="end-live">
          {loading ? (
            <p className="note">
              <span className="end-spinner end-spinner-navy" aria-hidden="true" />
              {s.checking}
            </p>
          ) : null}
        </div>
        <div role="alert">
          {result.kind === 'error' ? (
            <p className="end-alert">
              <Icon name="alert" small />
              <span>{s[result.message]}</span>
            </p>
          ) : null}
        </div>

        {result.kind === 'found' ? (
          <section className="coupon end-receipt" aria-labelledby={`${id}-result`}>
            <div className="end-receipt-row">
              <h2 id={`${id}-result`} ref={resultHeading} tabIndex={-1} className="end-status end-status-lg">
                <span className="end-dot" aria-hidden="true" />
                {api.mode === 'demo' ? s.demoLabel : s.statuses[result.status.status].label}
              </h2>
              <p className="help">{api.mode === 'demo' ? s.demoDetail : s.statuses[result.status.status].detail}</p>
              <dl className="caps ink-2 end-facts">
                <div>
                  <dt>{s.caseLabel}</dt>
                  <dd className="carbon num">{result.status.caseCode}</dd>
                </div>
                <div>
                  <dt>{s.updated}</dt>
                  <dd>
                    <time className="carbon num" dateTime={result.status.updatedAt}>
                      {formatDate(result.status.updatedAt, locale, true)}
                    </time>
                  </dd>
                </div>
              </dl>
            </div>
            <div className="perf" aria-hidden="true" />
            <div className="end-receipt-row">
              <h3 className="caps ink-2">{s.messages}</h3>
              {result.status.messages.length === 0 ? (
                <p className="help end-help-below">{s.noMessages}</p>
              ) : (
                <ol className="end-messages">
                  {result.status.messages.map((m, i) => (
                    <li key={i}>
                      <time className="caps carbon num" dateTime={m.at}>
                        {formatDate(m.at, locale, true)}
                      </time>
                      <p>{m.body}</p>
                    </li>
                  ))}
                </ol>
              )}
            </div>
          </section>
        ) : null}
        <DemoNote />
      </div>
      <div className="actions">
        <button type="button" className="btn btn-ghost" onClick={() => show({ name: 'home' })}>
          <Icon name="back" />
          {s.home}
        </button>
        <button
          type="submit"
          form={`${id}-form`}
          className="btn btn-primary"
          disabled={loading}
          aria-busy={loading || undefined}
        >
          {loading ? s.checking : s.check}
          <Icon name="arrow" />
        </button>
      </div>
    </div>
  );
}
