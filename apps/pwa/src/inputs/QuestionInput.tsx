import { tr, type Answer, type Choice, type Question } from '@legalpuente/schema';
import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { useApp, useStrings } from '../store';
import { Dictate } from './Dictate';
import { TableInput } from './TableInput';
import { today } from './today';
import './inputs.css';

export interface QuestionInputProps {
  question: Question;
  value: Answer | undefined;
  onChange: (answer: Answer | undefined) => void;
}

/**
 * The answer control for one question, rendered inside an open `.coupon-body`. The caller renders the
 * prompt (with id `${question.id}-prompt`), help and the decline buttons. Clearing the control reports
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

function Control({ question, value, onChange }: QuestionInputProps) {
  const labelledBy = `${question.id}-prompt`;
  switch (question.input) {
    case 'shortText':
      return <ShortText labelledBy={labelledBy} value={value} onChange={onChange} />;
    case 'longText':
      return <LongText labelledBy={labelledBy} value={value} onChange={onChange} />;
    case 'date':
      return <DateInput id={question.id} labelledBy={labelledBy} value={value} onChange={onChange} />;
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
          id={question.id}
          labelledBy={labelledBy}
          multi={question.input === 'multi'}
          choices={question.choices}
          value={value}
          onChange={onChange}
        />
      );
    case 'table':
      return (
        <TableInput
          id={question.id}
          labelledBy={labelledBy}
          columns={question.columns}
          rowNoun={question.rowNoun}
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

function ShortText({ labelledBy, value, onChange }: FieldProps) {
  const ref = useRef<HTMLInputElement>(null);
  useDesktopAutofocus(ref);
  return (
    <input
      ref={ref}
      className="field"
      type="text"
      aria-labelledby={labelledBy}
      maxLength={5_000}
      autoComplete="off"
      value={value?.kind === 'text' ? value.text : ''}
      onChange={(e) => {
        const text = e.target.value;
        onChange(text.trim() ? { kind: 'text', text } : undefined);
      }}
    />
  );
}

function LongText({ labelledBy, value, onChange }: FieldProps) {
  const ref = useRef<HTMLTextAreaElement>(null);
  useDesktopAutofocus(ref);
  const text = value?.kind === 'text' ? value.text : '';
  const dictated = value?.kind === 'text' && value.dictated === true;

  // Grow with the answer so the whole account stays readable without an inner scrollbar.
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight + el.offsetHeight - el.clientHeight}px`;
  }, [text]);

  const emit = (next: string, fromDictation: boolean) => {
    if (!next.trim()) return onChange(undefined);
    onChange(fromDictation || dictated ? { kind: 'text', text: next, dictated: true } : { kind: 'text', text: next });
  };

  return (
    <>
      <textarea
        ref={ref}
        className="field field-ruled qi-long"
        aria-labelledby={labelledBy}
        maxLength={100_000}
        rows={7}
        value={text}
        onChange={(e) => emit(e.target.value, false)}
      />
      <Dictate
        onText={(spoken) => {
          const current = ref.current?.value ?? text;
          const base = current.trimEnd();
          emit(base ? `${base} ${spoken}` : spoken, true);
        }}
      />
    </>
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
// Date

const DATE_STRINGS = {
  es: {
    approxToggle: 'Solo sé la fecha aproximada',
    approxPlaceholder: 'por ejemplo: abril de 2018',
    future: 'La fecha no puede ser después de hoy.',
  },
  en: {
    approxToggle: 'I only know the approximate date',
    approxPlaceholder: 'for example: April 2018',
    future: 'The date cannot be after today.',
  },
};

function DateInput({ id, labelledBy, value, onChange }: FieldProps & { id: string }) {
  const s = useStrings(DATE_STRINGS);
  const max = today();
  const date = value?.kind === 'date' ? value : undefined;

  // Both drafts are kept, so flipping the toggle back and forth loses nothing.
  const [approx, setApprox] = useState(date?.approx !== undefined && date.exact === undefined);
  const [exact, setExact] = useState(date?.exact ?? '');
  const [approxText, setApproxText] = useState(date?.approx ?? '');
  const [seen, setSeen] = useState(value);
  if (value !== seen) {
    setSeen(value);
    if (value?.kind === 'declined') {
      setExact('');
      setApproxText('');
    }
  }

  const approxRef = useRef<HTMLInputElement>(null);
  const [focusApprox, setFocusApprox] = useState(false);
  useEffect(() => {
    if (!focusApprox) return;
    approxRef.current?.focus();
    setFocusApprox(false);
  }, [focusApprox]);

  const future = !approx && exact !== '' && exact > max;
  const errorId = `${id}-future`;

  const emitExact = (next: string) =>
    onChange(next && next <= max ? { kind: 'date', exact: next } : undefined);
  const emitApprox = (next: string) => onChange(next.trim() ? { kind: 'date', approx: next } : undefined);

  return (
    <div className="qi-date">
      {approx ? (
        <input
          ref={approxRef}
          className="field"
          type="text"
          aria-labelledby={labelledBy}
          placeholder={s.approxPlaceholder}
          maxLength={500}
          autoComplete="off"
          value={approxText}
          onChange={(e) => {
            setApproxText(e.target.value);
            emitApprox(e.target.value);
          }}
        />
      ) : (
        <>
          <input
            className="field qi-date-exact num"
            type="date"
            max={max}
            aria-labelledby={labelledBy}
            aria-invalid={future || undefined}
            aria-describedby={future ? errorId : undefined}
            value={exact}
            onChange={(e) => {
              setExact(e.target.value);
              emitExact(e.target.value);
            }}
          />
          <p className="qi-error" id={errorId} aria-live="polite">
            {future ? s.future : ''}
          </p>
        </>
      )}
      <label className="qi-check">
        <input
          type="checkbox"
          checked={approx}
          onChange={(e) => {
            const next = e.target.checked;
            setApprox(next);
            if (next) {
              emitApprox(approxText);
              setFocusApprox(true);
            } else {
              emitExact(exact);
            }
          }}
        />
        <span>{s.approxToggle}</span>
      </label>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Single and multiple choice

const CHOICE_STRINGS = {
  es: { specify: 'especifique', clear: 'Quitar selección' },
  en: { specify: 'please specify', clear: 'Clear selection' },
};

function ChoiceInput({
  id,
  labelledBy,
  multi,
  choices,
  value,
  onChange,
}: FieldProps & { id: string; multi: boolean; choices: readonly Choice[] }) {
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
                <input
                  className="field qi-specify"
                  type="text"
                  aria-label={`${label}: ${s.specify}`}
                  maxLength={5_000}
                  autoComplete="off"
                  value={specify[choice.value] ?? ''}
                  onChange={(e) => emit(selected, { ...specify, [choice.value]: e.target.value })}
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
