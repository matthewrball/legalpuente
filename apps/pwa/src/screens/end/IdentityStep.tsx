import { IDENTITY_SHEET, isVisible, tr, type Answer, type Answers, type Question } from '@legalpuente/schema';
import { useId, useState } from 'react';
import { QuestionInput } from '../../inputs/QuestionInput';
import { useApp, useStrings } from '../../store';
import { Actions, ScreenHead } from '../../ui/Frame';
import { Icon } from '@legalpuente/ui/Icon';
import './end.css';

const S = {
  es: {
    title: '¿Desea dejarnos más datos y un contacto seguro?',
    lede: 'Es opcional. Ya tenemos su firma de consentimiento, cifrada y aparte de su relato.',
    anonymous: 'No dejar más datos',
    anonymousHelp: 'Aparte de su firma, no le pediremos nada que le identifique.',
    share: 'Sí, dejar mis datos',
    shareHelp: 'Llene solo lo que quiera. Todo es opcional.',
    privacy:
      'Sus datos se cifran en este teléfono antes de salir. Solo el equipo autorizado puede abrirlos, y se guardan aparte de su relato.',
    dataTitle: 'Sus datos',
    cleared: 'Borramos los datos que había escrito.',
    addRow: (noun: string) => `Añadir ${noun}`,
    removeRow: (noun: string, n: number) => `Quitar ${noun} ${n}`,
    rowTitle: (noun: string, n: number) => `${noun[0]?.toUpperCase()}${noun.slice(1)} ${n}`,
    noRows: 'Todavía no ha añadido ninguno.',
  },
  en: {
    title: 'Would you like to leave more details and a safe contact?',
    lede: 'This is optional. We already have your consent signature, encrypted and kept apart from your account.',
    anonymous: 'Don’t leave more details',
    anonymousHelp: 'Apart from your signature, we will not ask for anything that identifies you.',
    share: 'Yes, leave my details',
    shareHelp: 'Fill in only what you want. Everything is optional.',
    privacy:
      'Your details are encrypted on this phone before they leave it. Only the authorized team can open them, and they are stored apart from your account.',
    dataTitle: 'Your details',
    cleared: 'We erased the details you had typed.',
    addRow: (noun: string) => `Add ${noun}`,
    removeRow: (noun: string, n: number) => `Remove ${noun} ${n}`,
    rowTitle: (noun: string, n: number) => `${noun[0]?.toUpperCase()}${noun.slice(1)} ${n}`,
    noRows: 'You have not added any yet.',
  },
};

export function IdentityStep() {
  const { draft, updateDraft, next, back } = useApp();
  const s = useStrings(S);
  const name = useId();
  const [cleared, setCleared] = useState(false);
  if (!draft) return null;

  const sharing = draft.shareIdentity === true;

  function choose(share: boolean) {
    // Choosing anonymity erases what was typed, so a name can never travel with an "anonymous" account.
    const hadData = Object.keys(draft?.identity.answers ?? {}).length > 0;
    updateDraft((d) => ({
      ...d,
      shareIdentity: share,
      identity: share ? d.identity : { ...d.identity, answers: {} },
    }));
    setCleared(!share && hadData);
  }

  function onNext() {
    if (draft?.shareIdentity === null) updateDraft((d) => ({ ...d, shareIdentity: false }));
    next();
  }

  return (
    <div className="screen end">
      <ScreenHead title={s.title} lede={s.lede} small />
      <div className="coupons">
        <section className="coupon">
          <div className="coupon-body">
            <fieldset className="options">
              <legend className="sr-only">{s.title}</legend>
              {[false, true].map((value) => (
                <label key={String(value)} className="option" data-checked={sharing === value}>
                  <input type="radio" name={name} checked={sharing === value} onChange={() => choose(value)} />
                  <span className="end-opt">
                    <span className="end-opt-title">{value ? s.share : s.anonymous}</span>
                    <span className="help">{value ? s.shareHelp : s.anonymousHelp}</span>
                  </span>
                </label>
              ))}
            </fieldset>
            <p className="sr-only" role="status">
              {cleared ? s.cleared : ''}
            </p>
            <div className="perf" aria-hidden="true" />
            <p className="end-assure">
              <Icon name="shield" small />
              <span>{s.privacy}</span>
            </p>
          </div>
        </section>

        {sharing ? (
          <section className="coupon" aria-labelledby={`${name}-data`}>
            <div className="coupon-body end-fields">
              <h2 id={`${name}-data`} className="caps ink-2">
                {s.dataTitle}
              </h2>
              {IDENTITY_SHEET.filter((q) => isVisible(q, draft.identity.answers)).map((q) => (
                <IdentityField key={q.id} question={q} />
              ))}
            </div>
          </section>
        ) : null}
      </div>
      <Actions onBack={back} onNext={onNext} />
    </div>
  );
}

function IdentityField({ question }: { question: Question }) {
  const { draft, updateDraft, locale } = useApp();
  const s = useStrings(S);
  const id = useId();
  const answer = draft?.identity.answers[question.id];

  function save(next: Answer | undefined) {
    updateDraft((d) => {
      const answers = { ...d.identity.answers };
      if (next === undefined) delete answers[question.id];
      else answers[question.id] = next;
      return { ...d, identity: { ...d.identity, answers: dropHidden(answers) } };
    });
  }

  const label = tr(question.prompt, locale);
  const help = question.help ? tr(question.help, locale) : null;
  const helpId = help ? `${id}-help` : undefined;

  if (question.input === 'table') {
    const rows = answer?.kind === 'table' ? answer.rows : [];
    const noun = tr(question.rowNoun, locale);
    const setRows = (next: Record<string, string>[]) =>
      save(next.length > 0 ? { kind: 'table', rows: next } : undefined);
    return (
      <fieldset className="end-field end-table" aria-describedby={helpId}>
        <legend className="label">{label}</legend>
        {help ? (
          <p id={helpId} className="help">
            {help}
          </p>
        ) : null}
        {rows.length === 0 ? <p className="help">{s.noRows}</p> : null}
        <ol className="end-rows">
          {rows.map((row, i) => (
            <li key={i} className="end-row">
              <div className="end-row-head">
                <span className="caps carbon num">{s.rowTitle(noun, i + 1)}</span>
                <button
                  type="button"
                  className="btn btn-quiet end-icon-btn"
                  onClick={() => setRows(rows.filter((_, j) => j !== i))}
                >
                  <Icon name="trash" small label={s.removeRow(noun, i + 1)} />
                </button>
              </div>
              {question.columns.map((col) => {
                const fieldId = `${id}-${i}-${col.id}`;
                return (
                  <div key={col.id}>
                    <label className="label" htmlFor={fieldId}>
                      {tr(col.label, locale)}
                    </label>
                    <input
                      id={fieldId}
                      className="field"
                      type="text"
                      autoComplete="off"
                      value={row[col.id] ?? ''}
                      onChange={(e) => setRows(rows.map((r, j) => (j === i ? { ...r, [col.id]: e.target.value } : r)))}
                    />
                  </div>
                );
              })}
            </li>
          ))}
        </ol>
        <button type="button" className="btn btn-line" onClick={() => setRows([...rows, {}])}>
          <Icon name="plus" small />
          {s.addRow(noun)}
        </button>
      </fieldset>
    );
  }

  if (question.input === 'single' || question.input === 'multi') {
    return (
      <div className="end-field">
        <p className="label" id={`${question.id}-prompt`}>
          {label}
        </p>
        {help ? (
          <p id={helpId} className="help end-help">
            {help}
          </p>
        ) : null}
        {/* No dictation here: a voice recording would carry identity into the testimony's key. */}
        <QuestionInput question={question} value={answer} onChange={save} dictation={false} />
      </div>
    );
  }

  const text = answer?.kind === 'text' ? answer.text : '';
  const onChange = (value: string) => save(value ? { kind: 'text', text: value } : undefined);
  return (
    <div className="end-field">
      <label className="label" htmlFor={id}>
        {label}
      </label>
      {help ? (
        <p id={helpId} className="help end-help">
          {help}
        </p>
      ) : null}
      {question.input === 'longText' ? (
        <textarea
          id={id}
          className="field field-ruled end-ruled-short"
          aria-describedby={helpId}
          value={text}
          rows={4}
          onChange={(e) => onChange(e.target.value)}
        />
      ) : (
        <input
          id={id}
          className="field"
          type="text"
          autoComplete="off"
          aria-describedby={helpId}
          value={text}
          onChange={(e) => onChange(e.target.value)}
        />
      )}
    </div>
  );
}

/** Answers to questions that are no longer shown (the document number once no type is chosen) are never sent. */
function dropHidden(answers: Answers): Answers {
  const kept: Answers = {};
  for (const q of IDENTITY_SHEET) {
    const answer = answers[q.id];
    if (answer && isVisible(q, answers)) kept[q.id] = answer;
  }
  return kept;
}
