import { tr, type Answer, type Answers as AnswerMap, type EvidenceItem, type Instrument, type Locale, type Question } from '@legalpuente/schema';
import { Icon } from '@legalpuente/ui/Icon';
import { useId, useState } from 'react';
import { useAdmin, useStrings } from '../store';
import { RecordingPlayer } from './Evidence';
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
import { S, TAG_LABEL, TAG_LETTER } from './strings';
import { useTranscripts } from './Transcript';

interface Props {
  instrument: Instrument;
  answers: AnswerMap;
  staff: AnswerMap;
  /** Voice recordings by the question they answer. */
  recordings: ReadonlyMap<string, readonly EvidenceItem[]>;
  onStaffChange(id: string, answer: Answer | undefined): void;
}

const NO_RECORDINGS: readonly EvidenceItem[] = [];

export function AnswersPanel({ instrument, answers, staff, recordings, onStaffChange }: Props) {
  const { locale } = useAdmin();
  const s = useStrings(S);
  const { saved } = useTranscripts();
  const [onlyAnswered, setOnlyAnswered] = useState(false);
  const jumpId = useId();
  const all = mergedAnswers(answers, staff);
  const sections = instrument.sections.map((section) => ({ section, tally: tallySection(section, all) })).filter((x) => x.tally.total > 0);

  return (
    <section className="case-panel case-account" aria-labelledby="case-answers">
      <div className="case-panel-head">
        <h2 id="case-answers" className="sr-only">
          {s.answers}
        </h2>
        <div className="case-panel-tools">
          <label className="case-switch">
            <input type="checkbox" role="switch" checked={onlyAnswered} onChange={(e) => setOnlyAnswered(e.target.checked)} />
            <span className="case-switch-track" aria-hidden="true" />
            {s.onlyAnswered}
          </label>
          <label className="sr-only" htmlFor={jumpId}>
            {s.jumpTo}
          </label>
          <select
            id={jumpId}
            className="case-jump"
            value=""
            onChange={(e) => {
              const head = document.getElementById(`sec-${e.target.value}`);
              head?.scrollIntoView({ block: 'start' });
              head?.focus({ preventScroll: true });
            }}
          >
            <option value="" disabled>
              {s.jumpTo}
            </option>
            {sections.map(({ section, tally }) => (
              <option key={section.id} value={section.id}>
                {section.id} · {tr(section.title, locale)} ({tally.answered}/{tally.total})
              </option>
            ))}
          </select>
        </div>
      </div>
      {sections.map(({ section, tally }) => {
        const staffSection = isStaffSection(section);
        const respondentAnswered = tally.visible.some((q) => !isStaffQuestion(section, q) && answers[q.id] !== undefined);
        const anyRespondent = tally.visible.some((q) => !isStaffQuestion(section, q));
        const skipped = anyRespondent && !respondentAnswered;
        const shown = tally.visible.filter(
          (q) => !onlyAnswered || isStaffQuestion(section, q) || all[q.id] !== undefined || recordings.has(q.id),
        );
        return (
          <section key={section.id} className="case-section" data-staff={staffSection || undefined} aria-labelledby={`sec-${section.id}`}>
            <header className="case-section-head">
              <h3 id={`sec-${section.id}`} tabIndex={-1}>
                <span className="case-ref num">{section.id}</span> {tr(section.title, locale)}
              </h3>
              <span className="case-section-tags">
                {staffSection ? <span className="chip case-chip-staff">{s.staffSection}</span> : null}
                {section.sensitive ? <TagChip tag="sensitive" locale={locale} /> : null}
                <span className="case-tally num">{s.answeredOf(tally.answered, tally.total)}</span>
              </span>
            </header>
            {skipped ? (
              <p className="case-skip">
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
                  ) : skipped && !onlyAnswered && !recordings.has(q.id) ? null : (
                    <li key={q.id} className="case-q">
                      <QuestionHead question={q} locale={locale} />
                      <AnswerView
                        question={q}
                        answer={answers[q.id]}
                        locale={locale}
                        teamTranscribed={(recordings.get(q.id) ?? NO_RECORDINGS).some((r) => saved[r.uploadId]?.text.trim())}
                        // A checklist left blank in a section the person answered: they saw it and marked nothing.
                        nothingMarked={q.input === 'multi' && respondentAnswered}
                      />
                      {(recordings.get(q.id) ?? NO_RECORDINGS).map((r) => (
                        <RecordingPlayer key={r.id} item={r} />
                      ))}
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

function TagChip({ tag, locale }: { tag: keyof typeof TAG_LETTER; locale: Locale }) {
  return (
    <span className="case-tag" data-tag={tag} title={TAG_LABEL[locale][tag]}>
      <span className="case-tag-letter" aria-hidden="true">
        {TAG_LETTER[tag]}
      </span>
      {TAG_LABEL[locale][tag]}
    </span>
  );
}

const NUMBERED_REF = /^[A-Z]+\.\d+$/;

function QuestionHead({ question, locale, htmlFor, staff }: { question: Question; locale: Locale; htmlFor?: string; staff?: boolean }) {
  const s = useStrings(S);
  const Label = htmlFor ? 'label' : 'p';
  const numbered = NUMBERED_REF.test(question.ref);
  return (
    <div className="case-q-head">
      <Label className="case-prompt" {...(htmlFor ? { htmlFor } : {})}>
        {/* Descriptive refs for unnumbered fields ("A.alias_entrevistadora") stay in the tooltip, like in the PWA. */}
        {numbered ? <span className="case-ref num">{question.ref}</span> : null}
        <span title={numbered ? undefined : question.ref}>{tr(question.prompt, locale)}</span>
      </Label>
      {staff || question.tags?.length ? (
        <span className="case-tags">
          {staff ? <span className="chip case-chip-staff">{s.staffQuestion}</span> : null}
          {question.tags?.map((t) => (
            <TagChip key={t} tag={t} locale={locale} />
          ))}
        </span>
      ) : null}
    </div>
  );
}

/**
 * `teamTranscribed`: staff saved a transcript of the answer's recording, shown with the recording instead of "pending".
 * `nothingMarked`: a blank checklist reads as nothing marked rather than no answer.
 */
export function AnswerView({
  question,
  answer,
  locale,
  teamTranscribed = false,
  nothingMarked = false,
}: {
  question: Question;
  answer: Answer | undefined;
  locale: Locale;
  teamTranscribed?: boolean;
  nothingMarked?: boolean;
}) {
  const s = useStrings(S);
  if (!answer) return <p className="case-answer case-muted">{nothingMarked ? s.nothingMarked : s.noAnswer}</p>;
  switch (answer.kind) {
    case 'declined':
      return (
        <p className="case-answer">
          <span className="stamp">{DECLINED_LABEL[locale][answer.reason]}</span>
        </p>
      );
    case 'text': {
      const pending = answer.transcriptPending === true && !teamTranscribed;
      return (
        <div className="case-answer">
          {answer.dictated || pending ? (
            <p className="case-answer-flags">
              {answer.dictated ? (
                <span className="case-dictated caps">
                  <Icon name="mic" small />
                  {s.dictated}
                </span>
              ) : null}
              {pending ? (
                <span className="chip case-chip-pending">
                  <Icon name="clock" small />
                  {s.transcriptPending}
                </span>
              ) : null}
            </p>
          ) : null}
          {answer.text.trim() ? (
            <p className="case-text">{answer.text}</p>
          ) : pending ? (
            <p className="case-muted">{s.noTranscript}</p>
          ) : null}
        </div>
      );
    }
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

