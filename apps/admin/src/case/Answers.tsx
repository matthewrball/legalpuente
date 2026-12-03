import { tr, type Answer, type Answers as AnswerMap, type Instrument, type Locale, type Question } from '@legalpuente/schema';
import { Icon } from '@legalpuente/ui/Icon';
import { useId, useState } from 'react';
import { useAdmin, useStrings } from '../store';
import {
  answerText,
  choiceLabels,
  DECLINED_LABEL,
  isStaffQuestion,
  isStaffSection,
  mergedAnswers,
  tableCell,
  tallySection,
} from './format';
import { S, TAG_LABEL } from './strings';

interface Props {
  instrument: Instrument;
  answers: AnswerMap;
  staff: AnswerMap;
  onStaffChange(id: string, answer: Answer | undefined): void;
}

export function AnswersPanel({ instrument, answers, staff, onStaffChange }: Props) {
  const { locale } = useAdmin();
  const s = useStrings(S);
  const [onlyAnswered, setOnlyAnswered] = useState(false);
  const all = mergedAnswers(answers, staff);

  return (
    <section className="case-block" aria-labelledby="case-answers" id="case-sec-answers">
      <div className="case-block-head">
        <h2 id="case-answers" className="case-h2">
          {s.answers}
        </h2>
        <label className="case-toggle">
          <input type="checkbox" checked={onlyAnswered} onChange={(e) => setOnlyAnswered(e.target.checked)} />
          {s.onlyAnswered}
        </label>
      </div>
      {instrument.sections.map((section) => {
        const tally = tallySection(section, all);
        if (tally.total === 0) return null;
        const staffSection = isStaffSection(section);
        const respondentAnswered = tally.visible.some((q) => !isStaffQuestion(section, q) && answers[q.id] !== undefined);
        const anyRespondent = tally.visible.some((q) => !isStaffQuestion(section, q));
        const skipped = anyRespondent && !respondentAnswered;
        const shown = tally.visible.filter((q) => !onlyAnswered || isStaffQuestion(section, q) || all[q.id] !== undefined);
        return (
          <section key={section.id} className="case-section" data-staff={staffSection || undefined} aria-labelledby={`sec-${section.id}`}>
            <header className="case-section-head">
              <h3 id={`sec-${section.id}`}>
                <span className="caps carbon case-ref">{section.id}</span> {tr(section.title, locale)}
              </h3>
              {staffSection ? <span className="chip">{s.staffSection}</span> : null}
              {section.sensitive ? <span className="chip">{TAG_LABEL[locale].sensitive}</span> : null}
              <span className="case-tally num">{s.answeredOf(tally.answered, tally.total)}</span>
            </header>
            {skipped ? (
              <p className="case-muted case-skip">
                <Icon name="eye" small />
                {section.sensitive ? s.skippedSensitive : s.nothingAnswered}
              </p>
            ) : null}
            {shown.length ? (
              <ol className="case-qs">
                {shown.map((q) =>
                  isStaffQuestion(section, q) ? (
                    <li key={q.id} className="case-q case-q-staff">
                      <StaffField question={q} value={staff[q.id]} locale={locale} onChange={(a) => onStaffChange(q.id, a)} />
                    </li>
                  ) : skipped && !onlyAnswered ? null : (
                    <li key={q.id} className="case-q">
                      <QuestionHead question={q} locale={locale} />
                      <AnswerView question={q} answer={answers[q.id]} locale={locale} />
                    </li>
                  ),
                )}
              </ol>
            ) : null}
          </section>
        );
      })}
    </section>
  );
}

const NUMBERED_REF = /^[A-Z]+\.\d+$/;

function QuestionHead({ question, locale, htmlFor, staff }: { question: Question; locale: Locale; htmlFor?: string; staff?: boolean }) {
  const s = useStrings(S);
  const Label = htmlFor ? 'label' : 'p';
  return (
    <div className="case-q-head">
      {/* Descriptive refs for unnumbered fields ("A.alias_entrevistadora") stay in the tooltip, like in the PWA. */}
      <span className="caps carbon case-ref num" title={question.ref}>
        {NUMBERED_REF.test(question.ref) ? question.ref : ''}
      </span>
      <Label className="case-prompt" {...(htmlFor ? { htmlFor } : {})}>
        {tr(question.prompt, locale)}
      </Label>
      <span className="case-tags">
        {staff ? <span className="chip">{s.staffQuestion}</span> : null}
        {question.tags?.map((t) => (
          <span key={t} className="chip">
            {TAG_LABEL[locale][t]}
          </span>
        ))}
      </span>
    </div>
  );
}

export function AnswerView({ question, answer, locale }: { question: Question; answer: Answer | undefined; locale: Locale }) {
  const s = useStrings(S);
  if (!answer) return <p className="case-answer case-muted">{s.noAnswer}</p>;
  switch (answer.kind) {
    case 'declined':
      return (
        <p className="case-answer">
          <span className="stamp">{DECLINED_LABEL[locale][answer.reason]}</span>
        </p>
      );
    case 'text':
      return (
        <div className="case-answer">
          {answer.dictated ? (
            <span className="case-dictated caps">
              <Icon name="mic" small />
              {s.dictated}
            </span>
          ) : null}
          <p className="case-text">{answer.text}</p>
        </div>
      );
    case 'choice':
      return (
        <ul className="case-answer case-choices">
          {choiceLabels(question, answer, locale).map((l, i) => (
            <li key={i}>{l}</li>
          ))}
        </ul>
      );
    case 'table': {
      if (question.input !== 'table') return <p className="case-answer">{JSON.stringify(answer.rows)}</p>;
      return (
        <div className="case-answer case-table-wrap">
          <table className="case-table">
            <thead>
              <tr>
                <th scope="col" className="num">
                  #
                </th>
                {question.columns.map((c) => (
                  <th key={c.id} scope="col">
                    {tr(c.label, locale)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {answer.rows.map((row, i) => (
                <tr key={i}>
                  <td className="num carbon">{i + 1}</td>
                  {question.columns.map((c) => (
                    <td key={c.id}>{tableCell(question, c.id, row[c.id], locale)}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    }
    default:
      return <p className="case-answer num">{answerText(question, answer, locale)}</p>;
  }
}

/** Editable control for a staff-only question, producing an Answer of the right kind (undefined = empty). */
function StaffField({
  question,
  value,
  locale,
  onChange,
}: {
  question: Question;
  value: Answer | undefined;
  locale: Locale;
  onChange(answer: Answer | undefined): void;
}) {
  const s = useStrings(S);
  const id = useId();
  const head = <QuestionHead question={question} locale={locale} htmlFor={question.input === 'single' || question.input === 'multi' || question.input === 'table' || question.input === 'date' ? undefined : id} staff />;
  const help = question.help ? <p className="help">{tr(question.help, locale)}</p> : null;

  switch (question.input) {
    case 'shortText':
    case 'longText': {
      const text = value?.kind === 'text' ? value.text : '';
      const set = (t: string) => onChange(t.trim() ? { kind: 'text', text: t } : undefined);
      return (
        <div className="case-staff">
          {head}
          {help}
          {question.input === 'shortText' ? (
            <input id={id} className="field" value={text} onChange={(e) => set(e.target.value)} />
          ) : (
            <textarea id={id} className="field case-textarea" rows={4} value={text} onChange={(e) => set(e.target.value)} />
          )}
        </div>
      );
    }
    case 'number': {
      const num = value?.kind === 'number' ? String(value.value) : '';
      return (
        <div className="case-staff">
          {head}
          {help}
          <span className="case-number">
            <input
              id={id}
              className="field num"
              type="number"
              inputMode="decimal"
              min={question.min}
              max={question.max}
              value={num}
              onChange={(e) => {
                const n = e.target.valueAsNumber;
                onChange(Number.isFinite(n) ? { kind: 'number', value: n } : undefined);
              }}
            />
            {question.unit ? <span className="ink-2">{tr(question.unit, locale)}</span> : null}
          </span>
        </div>
      );
    }
    case 'date': {
      const exact = value?.kind === 'date' ? (value.exact ?? '') : '';
      const approx = value?.kind === 'date' ? (value.approx ?? '') : '';
      const set = (e: string, a: string) =>
        onChange(e || a.trim() ? { kind: 'date', ...(e ? { exact: e } : {}), ...(a.trim() ? { approx: a } : {}) } : undefined);
      return (
        <fieldset className="case-staff">
          <legend className="sr-only">{tr(question.prompt, locale)}</legend>
          {head}
          {help}
          <div className="case-date">
            <label>
              <span className="caps ink-2">{s.exact}</span>
              <input className="field num" type="date" value={exact} onChange={(e) => set(e.target.value, approx)} />
            </label>
            <label>
              <span className="caps ink-2">{s.approx}</span>
              <input className="field" value={approx} onChange={(e) => set(exact, e.target.value)} />
            </label>
          </div>
        </fieldset>
      );
    }
    case 'single': {
      const chosen = value?.kind === 'choice' ? value.values[0] : undefined;
      const specify = value?.kind === 'choice' ? value.specify : undefined;
      const choice = question.choices.find((c) => c.value === chosen);
      const pick = (v: string) => onChange(v ? { kind: 'choice', values: [v] } : undefined);
      return (
        <fieldset className="case-staff">
          <legend className="sr-only">{tr(question.prompt, locale)}</legend>
          {head}
          {help}
          {question.choices.length > 6 ? (
            <select className="field" value={chosen ?? ''} onChange={(e) => pick(e.target.value)} aria-label={tr(question.prompt, locale)}>
              <option value="">{s.choose}</option>
              {question.choices.map((c) => (
                <option key={c.value} value={c.value}>
                  {tr(c.label, locale)}
                </option>
              ))}
            </select>
          ) : (
            <div className="case-options">
              {question.choices.map((c) => (
                <label key={c.value} className="option case-option" data-checked={chosen === c.value}>
                  <input type="radio" name={id} checked={chosen === c.value} onChange={() => pick(c.value)} />
                  {tr(c.label, locale)}
                </label>
              ))}
              {chosen ? (
                <button type="button" className="btn btn-quiet case-clear" onClick={() => onChange(undefined)}>
                  {s.clear}
                </button>
              ) : null}
            </div>
          )}
          {choice?.specify ? (
            <input
              className="field case-specify"
              aria-label={tr(choice.label, locale)}
              value={specify?.[choice.value] ?? ''}
              onChange={(e) => onChange({ kind: 'choice', values: [choice.value], specify: { [choice.value]: e.target.value } })}
            />
          ) : null}
        </fieldset>
      );
    }
    case 'multi': {
      const values = value?.kind === 'choice' ? value.values : [];
      const specify = value?.kind === 'choice' ? (value.specify ?? {}) : {};
      const emit = (next: string[], spec: Record<string, string>) => {
        const kept = Object.fromEntries(Object.entries(spec).filter(([k]) => next.includes(k)));
        onChange(next.length ? { kind: 'choice', values: next, ...(Object.keys(kept).length ? { specify: kept } : {}) } : undefined);
      };
      const toggle = (v: string, on: boolean) => {
        const choice = question.choices.find((c) => c.value === v);
        let next = on ? [...values, v] : values.filter((x) => x !== v);
        if (on && choice?.exclusive) next = [v];
        else if (on) next = next.filter((x) => !question.choices.find((c) => c.value === x)?.exclusive);
        emit(next, specify);
      };
      return (
        <fieldset className="case-staff">
          <legend className="sr-only">{tr(question.prompt, locale)}</legend>
          {head}
          {help}
          <div className="case-options">
            {question.choices.map((c) => (
              <div key={c.value} className="case-option-wrap">
                <label className="option case-option" data-checked={values.includes(c.value)}>
                  <input type="checkbox" checked={values.includes(c.value)} onChange={(e) => toggle(c.value, e.target.checked)} />
                  {tr(c.label, locale)}
                </label>
                {c.specify && values.includes(c.value) ? (
                  <input
                    className="field case-specify"
                    aria-label={tr(c.label, locale)}
                    value={specify[c.value] ?? ''}
                    onChange={(e) => emit(values, { ...specify, [c.value]: e.target.value })}
                  />
                ) : null}
              </div>
            ))}
          </div>
        </fieldset>
      );
    }
    case 'table': {
      const rows = value?.kind === 'table' ? value.rows : [];
      const emit = (next: Record<string, string>[]) => onChange(next.length ? { kind: 'table', rows: next } : undefined);
      const setCell = (i: number, col: string, v: string) => emit(rows.map((r, j) => (j === i ? { ...r, [col]: v } : r)));
      return (
        <fieldset className="case-staff">
          <legend className="sr-only">{tr(question.prompt, locale)}</legend>
          {head}
          {help}
          {rows.length ? (
            <div className="case-table-wrap">
              <table className="case-table case-table-edit">
                <thead>
                  <tr>
                    {question.columns.map((c) => (
                      <th key={c.id} scope="col">
                        {tr(c.label, locale)}
                      </th>
                    ))}
                    <th scope="col">
                      <span className="sr-only">{s.removeRow}</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row, i) => (
                    <tr key={i}>
                      {question.columns.map((c) => {
                        const label = `${tr(c.label, locale)} ${i + 1}`;
                        return (
                          <td key={c.id}>
                            {c.input === 'choice' && c.choices ? (
                              <select className="field" aria-label={label} value={row[c.id] ?? ''} onChange={(e) => setCell(i, c.id, e.target.value)}>
                                <option value="">{s.choose}</option>
                                {c.choices.map((ch) => (
                                  <option key={ch.value} value={ch.value}>
                                    {tr(ch.label, locale)}
                                  </option>
                                ))}
                              </select>
                            ) : (
                              <input
                                className="field"
                                aria-label={label}
                                type={c.input === 'date' ? 'date' : 'text'}
                                value={row[c.id] ?? ''}
                                onChange={(e) => setCell(i, c.id, e.target.value)}
                              />
                            )}
                          </td>
                        );
                      })}
                      <td>
                        <button type="button" className="case-icon-btn" onClick={() => emit(rows.filter((_, j) => j !== i))}>
                          <Icon name="trash" small label={`${s.removeRow} ${i + 1}`} />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}
          <button type="button" className="btn btn-quiet case-add-row" onClick={() => emit([...rows, {}])}>
            <Icon name="plus" small />
            {s.addRow(tr(question.rowNoun, locale))}
          </button>
        </fieldset>
      );
    }
  }
}

