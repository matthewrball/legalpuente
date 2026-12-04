import { tr, type Answer, type Choice, type Question } from '@legalpuente/schema';
import { useEffect, useRef, useState, type RefObject } from 'react';
import { useApp, useStrings } from '../store';
import { Dictate } from './Dictate';
import { DateField, GrowText } from './fields';
import { TableInput } from './TableInput';
import './inputs.css';

export interface QuestionInputProps {
  question: Question;
  value: Answer | undefined;
  onChange: (answer: Answer | undefined) => void;
  /**
   * Offer dictation in the text fields (default). Off in the identity sheet: a voice recording there would carry
   * identity into the testimony, which is sealed to a different key.
   */
  dictation?: boolean;
}

/**
 * The answer control for one question, rendered inside an open `.coupon-body`. The caller renders the
 * prompt (with id `${question.id}-prompt`), help and the decline button. Clearing the control reports
 * `undefined` (skipped); a declined answer shows the control empty until the person types or picks.
 */
export function QuestionInput(props: QuestionInputProps) {
  // Keyed so local field state never leaks from one question to the next.
  return (
    <div className="qi">
      <Control key={props.question.id} {...props} />
    </div>
  );
}

function Control({ question, value, onChange, dictation = true }: QuestionInputProps) {
  const labelledBy = `${question.id}-prompt`;
  switch (question.input) {
    case 'shortText':
    case 'longText':
      return (
        <TextAnswer question={question} long={question.input === 'longText'} dictation={dictation} value={value} onChange={onChange} />
      );
    case 'date':
      return (
        <DateField
          id={question.id}
          labelledBy={labelledBy}
          value={value?.kind === 'date' ? value : undefined}
          cleared={value?.kind === 'declined'}
          onChange={(next) => onChange(next ? { kind: 'date', ...next } : undefined)}
        />
      );
    case 'number':
      return (
        <NumberInput
          id={question.id}
          labelledBy={labelledBy}
          min={question.min}
          max={question.max}
          unit={question.unit}
          value={value}
          onChange={onChange}
        />
      );
    case 'single':
    case 'multi':
      return (
        <ChoiceInput
          question={question}
          labelledBy={labelledBy}
          multi={question.input === 'multi'}
          choices={question.choices}
          dictation={dictation}
          value={value}
          onChange={onChange}
        />
      );
    case 'table':
      return (
        <TableInput
          id={question.id}
          questionRef={question.ref}
          labelledBy={labelledBy}
          columns={question.columns}
          rowNoun={question.rowNoun}
          dictation={dictation}
          value={value}
          onChange={onChange}
        />
      );
  }
}

interface FieldProps {
  labelledBy: string;
  value: Answer | undefined;
  onChange: (answer: Answer | undefined) => void;
}

/**
 * Focus the field on mount, but only with a mouse or trackpad: on touch screens the keyboard would
 * cover the question before the person has read it. Deferred one frame because the flow focuses the
 * step heading in a parent effect; the field is labelled by the prompt, so it is still announced.
 */
function useDesktopAutofocus(ref: RefObject<HTMLInputElement | HTMLTextAreaElement | null>) {
  useEffect(() => {
    if (!window.matchMedia('(pointer: fine)').matches) return;
    const frame = requestAnimationFrame(() => {
      const el = ref.current;
      if (!el) return;
      el.focus({ preventScroll: true });
      if (el instanceof HTMLTextAreaElement) el.setSelectionRange(el.value.length, el.value.length);
    });
    return () => cancelAnimationFrame(frame);
  }, [ref]);
}

// ---------------------------------------------------------------------------
// Text

/**
 * Text answer with its flags. `dictated` sticks once any dictation went in; `transcriptPending` follows what
 * the dictation reports (a kept recording still without transcript). Empty text survives only while a recording
 * waits for transcription, so the answer still points staff to it.
 */
function textAnswer(
  text: string,
  previous: Answer | undefined,
  flags?: { dictated: true; transcriptPending?: boolean },
): Answer | undefined {
  const prior = previous?.kind === 'text' ? previous : undefined;
  const dictated = flags?.dictated ?? prior?.dictated;
  const pending = flags && 'transcriptPending' in flags ? flags.transcriptPending : prior?.transcriptPending;
  if (!text.trim() && !pending) return undefined;
  return {
    kind: 'text',
    text,
    ...(dictated ? { dictated: true } : {}),
    ...(pending ? { transcriptPending: true } : {}),
  };
}

function TextAnswer({
  question,
  long,
  dictation,
  value,
  onChange,
}: {
  question: Question;
  long: boolean;
  dictation: boolean;
  value: Answer | undefined;
  onChange: (answer: Answer | undefined) => void;
}) {
  const ref = useRef<HTMLTextAreaElement>(null);
  useDesktopAutofocus(ref);
  const text = value?.kind === 'text' ? value.text : '';
  const field = (
    <GrowText
      ref={ref}
      className={long ? 'field-ruled qi-long' : undefined}
      aria-labelledby={`${question.id}-prompt`}
      maxLength={long ? 100_000 : 5_000}
      rows={long ? 7 : 1}
      autoComplete="off"
      value={text}
      onText={(next) => onChange(textAnswer(next, value))}
    />
  );
  if (!dictation) return field;
  return (
    <Dictate
      target={{ questionId: question.id, label: question.ref }}
      value={text}
      onChange={(next, flags) => onChange(textAnswer(next, value, flags))}
    >
      {field}
    </Dictate>
  );
}

// ---------------------------------------------------------------------------
// Number

const NUMBER_STRINGS = {
  es: {
    range: (min: number | undefined, max: number | undefined) =>
      min !== undefined && max !== undefined
        ? `Escriba un número entre ${min} y ${max}.`
        : min !== undefined
          ? `Escriba un número igual o mayor que ${min}.`
          : `Escriba un número igual o menor que ${max}.`,
  },
  en: {
    range: (min: number | undefined, max: number | undefined) =>
      min !== undefined && max !== undefined
        ? `Enter a number from ${min} to ${max}.`
        : min !== undefined
          ? `Enter a number of ${min} or more.`
          : `Enter a number of ${max} or less.`,
  },
};

function NumberInput({
  id,
  labelledBy,
  min,
  max,
  unit,
  value,
  onChange,
}: FieldProps & { id: string; min?: number; max?: number; unit?: { es: string; en: string } }) {
  const { locale } = useApp();
  const s = useStrings(NUMBER_STRINGS);
  const ref = useRef<HTMLInputElement>(null);
  useDesktopAutofocus(ref);

  const inRange = (n: number) => (min === undefined || n >= min) && (max === undefined || n <= max);
  const parse = (raw: string) => (raw === '' ? undefined : Number(raw));

  // Local text, so an out-of-range number stays visible next to its message instead of vanishing.
  const [raw, setRaw] = useState(value?.kind === 'number' ? String(value.value) : '');
  const [seen, setSeen] = useState(value);
  if (value !== seen) {
    setSeen(value);
    const shown = parse(raw);
    if (value?.kind === 'number') {
      if (shown !== value.value) setRaw(String(value.value));
    } else if (value?.kind === 'declined' || (shown !== undefined && inRange(shown))) {
      setRaw('');
    }
  }

  const shown = parse(raw);
  const invalid = shown !== undefined && !inRange(shown);
  const unitId = `${id}-unit`;
  const errorId = `${id}-range`;

  return (
    <>
      <div className="qi-number">
        <input
          ref={ref}
          className="field num"
          type="text"
          inputMode="numeric"
          pattern="[0-9]*"
          autoComplete="off"
          maxLength={12}
          aria-labelledby={unit ? `${labelledBy} ${unitId}` : labelledBy}
          aria-invalid={invalid || undefined}
          aria-describedby={invalid ? errorId : undefined}
          value={raw}
          onChange={(e) => {
            const next = e.target.value.replace(/\D/g, '');
            setRaw(next);
            const n = parse(next);
            onChange(n !== undefined && inRange(n) ? { kind: 'number', value: n } : undefined);
          }}
        />
        {unit ? (
          <span className="qi-unit" id={unitId}>
            {tr(unit, locale)}
          </span>
        ) : null}
      </div>
      <p className="qi-error" id={errorId} aria-live="polite">
        {invalid ? s.range(min, max) : ''}
      </p>
    </>
  );
}

// ---------------------------------------------------------------------------
// Single and multiple choice

const CHOICE_STRINGS = {
  es: { specify: 'especifique', clear: 'Quitar selección' },
  en: { specify: 'please specify', clear: 'Clear selection' },
};

function ChoiceInput({
  question,
  labelledBy,
  multi,
  choices,
  dictation,
  value,
  onChange,
}: FieldProps & { question: Question; multi: boolean; choices: readonly Choice[]; dictation: boolean }) {
  const id = question.id;
  const { locale } = useApp();
  const s = useStrings(CHOICE_STRINGS);
  const selected = value?.kind === 'choice' ? value.values : [];
  const specify = value?.kind === 'choice' ? (value.specify ?? {}) : {};

  const emit = (values: string[], texts: Record<string, string>) => {
    if (values.length === 0) return onChange(undefined);
    // Keep the instrument's order and only the notes of choices that are still selected.
    const ordered = choices.map((c) => c.value).filter((v) => values.includes(v));
    const kept = Object.fromEntries(Object.entries(texts).filter(([v, t]) => ordered.includes(v) && t.trim()));
    onChange(
      Object.keys(kept).length > 0
        ? { kind: 'choice', values: ordered, specify: kept }
        : { kind: 'choice', values: ordered },
    );
  };

  const toggle = (choice: Choice, checked: boolean) => {
    if (!multi) return emit([choice.value], specify);
    if (!checked) return emit(selected.filter((v) => v !== choice.value), specify);
    if (choice.exclusive) return emit([choice.value], specify);
    const exclusive = new Set(choices.filter((c) => c.exclusive).map((c) => c.value));
    emit([...selected.filter((v) => !exclusive.has(v)), choice.value], specify);
  };

  return (
    <fieldset className="qi-fieldset" aria-labelledby={labelledBy}>
      <div className="options">
        {choices.map((choice) => {
          const checked = selected.includes(choice.value);
          const label = tr(choice.label, locale);
          return (
            <div key={choice.value} className="qi-choice">
              <label className="option" data-checked={checked}>
                <input
                  type={multi ? 'checkbox' : 'radio'}
                  name={id}
                  value={choice.value}
                  checked={checked}
                  onChange={(e) => toggle(choice, e.target.checked)}
                />
                <span>{label}</span>
              </label>
              {choice.specify && checked ? (
                <Specify
                  question={question}
                  choice={choice}
                  choiceLabel={label}
                  genericLabel={s.specify}
                  dictation={dictation}
                  text={specify[choice.value] ?? ''}
                  onText={(text) => emit(selected, { ...specify, [choice.value]: text })}
                />
              ) : null}
            </div>
          );
        })}
      </div>
      {!multi && selected.length > 0 ? (
        <button type="button" className="btn btn-quiet qi-clear" onClick={() => onChange(undefined)}>
          {s.clear}
        </button>
      ) : null}
    </fieldset>
  );
}

/** The note revealed by "Otro", "Sí — ¿cuál?" or a contact method, with its own visible label when it has one. */
function Specify({
  question,
  choice,
  choiceLabel,
  genericLabel,
  dictation,
  text,
  onText,
}: {
  question: Question;
  choice: Choice;
  choiceLabel: string;
  genericLabel: string;
  dictation: boolean;
  text: string;
  onText: (text: string) => void;
}) {
  const { locale } = useApp();
  const fieldId = `${question.id}-${choice.value}-specify`;
  const label = choice.specifyLabel ? tr(choice.specifyLabel, locale) : null;
  const name = label ?? `${choiceLabel}: ${genericLabel}`;
  // Contact details (email, numbers) get the matching keyboard and are never dictated.
  if (choice.specifyType) {
    return (
      <div className="qi-specify">
        {label ? (
          <label className="label" htmlFor={fieldId}>
            {label}
          </label>
        ) : null}
        <input
          id={fieldId}
          className="field"
          type={choice.specifyType}
          inputMode={choice.specifyType}
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          maxLength={320}
          aria-label={label ? undefined : name}
          value={text}
          onChange={(e) => onText(e.target.value)}
        />
      </div>
    );
  }
  const field = (
    <GrowText
      id={fieldId}
      aria-label={label ? undefined : name}
      maxLength={5_000}
      autoComplete="off"
      value={text}
      onText={onText}
    />
  );
  return (
    <div className="qi-specify">
      {label ? (
        <label className="label" htmlFor={fieldId}>
          {label}
        </label>
      ) : null}
      {dictation ? (
        <Dictate
          compact
          fieldLabel={name}
          target={{ questionId: question.id, field: `specify.${choice.value}`, label: `${question.ref} ${choiceLabel}` }}
          value={text}
          onChange={onText}
        >
          {field}
        </Dictate>
      ) : (
        field
      )}
    </div>
  );
}
