import { Icon } from '@legalpuente/ui/Icon';
import { useEffect, useImperativeHandle, useLayoutEffect, useRef, useState, type Ref, type TextareaHTMLAttributes } from 'react';
import { useApp, useStrings } from '../store';
import { today } from './today';

/**
 * A text field that grows with its content, so a long dictated or typed answer is readable in full without an
 * inner scrollbar. Looks like a one-line field until there is more to show.
 */
export function GrowText({
  ref: outerRef,
  value,
  onText,
  rows = 1,
  className,
  ...rest
}: Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, 'value' | 'onChange'> & {
  ref?: Ref<HTMLTextAreaElement | null>;
  value: string;
  onText: (text: string) => void;
}) {
  const ref = useRef<HTMLTextAreaElement>(null);
  useImperativeHandle<HTMLTextAreaElement | null, HTMLTextAreaElement | null>(outerRef, () => ref.current, []);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight + el.offsetHeight - el.clientHeight}px`;
  }, [value]);
  return (
    <textarea
      {...rest}
      ref={ref}
      className={className ? `field qi-grow ${className}` : 'field qi-grow'}
      rows={rows}
      value={value}
      onChange={(e) => onText(e.target.value)}
    />
  );
}

const DATE_STRINGS = {
  es: {
    pick: 'Elegir fecha',
    approxToggle: 'Solo sé la fecha aproximada',
    approxPlaceholder: 'por ejemplo: abril de 2018',
    future: 'La fecha no puede ser después de hoy.',
  },
  en: {
    pick: 'Choose a date',
    approxToggle: 'I only know the approximate date',
    approxPlaceholder: 'for example: April 2018',
    future: 'The date cannot be after today.',
  },
};

export interface DateValue {
  exact?: string;
  approx?: string;
}

function formatExact(iso: string, locale: 'es' | 'en'): string {
  const [y, m, d] = iso.split('-').map(Number);
  if (!y || !m || !d) return iso;
  return new Intl.DateTimeFormat(locale === 'es' ? 'es-NI' : 'en-US', { dateStyle: 'long' }).format(new Date(y, m - 1, d));
}

/**
 * Exact date through the phone's own date picker, shown as a calendar button ("Elegir fecha") before it is
 * tapped, with a switch to an approximate date in words. Both drafts are kept, so flipping the switch loses
 * nothing. Never focused automatically: on phones focusing a date field opens the picker.
 */
export function DateField({
  id,
  labelledBy,
  value,
  cleared = false,
  onChange,
}: {
  id: string;
  /** Id(s) of the element(s) naming this field. */
  labelledBy: string;
  value: DateValue | undefined;
  /** The person chose «Prefiero no responder»: show the control empty. */
  cleared?: boolean;
  onChange: (next: DateValue | undefined) => void;
}) {
  const { locale } = useApp();
  const s = useStrings(DATE_STRINGS);
  const max = today();

  const [approx, setApprox] = useState(value?.approx !== undefined && value.exact === undefined);
  const [exact, setExact] = useState(value?.exact ?? '');
  const [approxText, setApproxText] = useState(value?.approx ?? '');
  // A declined answer empties the control.
  const [wasCleared, setWasCleared] = useState(cleared);
  if (cleared !== wasCleared) {
    setWasCleared(cleared);
    if (cleared) {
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
  const emitExact = (next: string) => onChange(next && next <= max ? { exact: next } : undefined);
  const emitApprox = (next: string) => onChange(next.trim() ? { approx: next } : undefined);

  const openPicker = (input: HTMLInputElement) => {
    try {
      input.showPicker();
    } catch {
      // Not allowed here (old browser, no user gesture): the native control still opens on tap.
    }
  };

  return (
    <div className="qi-date">
      {approx ? (
        <input
          ref={approxRef}
          id={id}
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
          <div className="qi-datepick" data-empty={exact === '' || undefined} data-invalid={future || undefined}>
            <Icon name="calendar" />
            <span className="qi-datepick-text num" id={`${id}-shown`} aria-hidden="true">
              {exact ? formatExact(exact, locale) : s.pick}
            </span>
            <Icon name="chevron" small />
            <input
              id={id}
              className="qi-datepick-input"
              type="date"
              max={max}
              aria-labelledby={labelledBy}
              aria-invalid={future || undefined}
              aria-describedby={future ? errorId : undefined}
              value={exact}
              onClick={(e) => openPicker(e.currentTarget)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  openPicker(e.currentTarget);
                }
              }}
              onChange={(e) => {
                setExact(e.target.value);
                emitExact(e.target.value);
              }}
            />
          </div>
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
