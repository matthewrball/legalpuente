import type { ContactChannel, Locale } from '@legalpuente/schema';
import { useEffect, useRef, useState } from 'react';
import { api } from '../../api';
import { TEST_PHASE } from '../../config';
import { useStrings, type Strings } from '../../store';
import { Icon } from '@legalpuente/ui/Icon';
import './end.css';

const S = {
  es: {
    copy: 'Copiar',
    copied: 'Copiado',
    failed: 'No se pudo copiar. Escríbalo a mano.',
    demo: 'Simulación: nadie recibe estos relatos ni responderá. Use solo datos ficticios.',
    testPhase: 'Fase de prueba: el equipo recibe lo que envíe. Use solo datos ficticios.',
  },
  en: {
    copy: 'Copy',
    copied: 'Copied',
    failed: 'Could not copy. Please write it down by hand.',
    demo: 'Simulation: no one receives these accounts or will reply. Use fictional data only.',
    testPhase: 'Test phase: the team receives what you send. Use fictional data only.',
  },
};

/** Copy a value to the clipboard. `what` completes the accessible name ("Copiar código de caso"). */
export function CopyButton({ text, what }: { text: string; what: string }) {
  const s = useStrings(S);
  const [state, setState] = useState<'idle' | 'done' | 'failed'>('idle');
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setState('done');
    } catch {
      setState('failed');
    }
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setState('idle'), 3000);
  }

  return (
    <div className="end-copy">
      <button type="button" className="btn btn-quiet" onClick={copy}>
        <Icon name={state === 'done' ? 'check' : 'copy'} small />
        {state === 'done' ? s.copied : s.copy}
        <span className="sr-only"> {what}</span>
      </button>
      <span role="status" className={state === 'failed' ? 'help' : 'sr-only'}>
        {state === 'done' ? s.copied : state === 'failed' ? s.failed : ''}
      </span>
    </div>
  );
}

/** Dashed label shown while the app runs without a backend, or during the test phase. */
export function DemoNote() {
  const s = useStrings(S);
  if (api.mode === 'demo') return <p className="end-demo">{s.demo}</p>;
  return TEST_PHASE ? <p className="end-demo">{s.testPhase}</p> : null;
}

/** `in_app` and `push` are no longer offered; their labels remain for drafts saved before they were retired. */
export const CHANNEL_LABELS: Strings<Record<ContactChannel, string>> = {
  es: {
    in_app: 'En la aplicación',
    push: 'Aviso en este teléfono',
    email: 'Correo electrónico',
    signal: 'Signal',
    whatsapp: 'WhatsApp',
    sms: 'Mensaje de texto (SMS)',
  },
  en: {
    in_app: 'In the app',
    push: 'Notification on this phone',
    email: 'Email',
    signal: 'Signal',
    whatsapp: 'WhatsApp',
    sms: 'Text message (SMS)',
  },
};

export function formatBytes(bytes: number, locale: Locale): string {
  const units = ['B', 'KB', 'MB', 'GB'] as const;
  let value = bytes;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit += 1;
  }
  const digits = unit > 0 && value < 10 ? 1 : 0;
  return `${new Intl.NumberFormat(locale, { maximumFractionDigits: digits }).format(value)} ${units[unit]}`;
}

export function formatDate(iso: string, locale: Locale, withTime = false): string {
  return new Intl.DateTimeFormat(locale === 'es' ? 'es-NI' : 'en-US', {
    dateStyle: 'medium',
    timeStyle: withTime ? 'short' : undefined,
  }).format(new Date(iso));
}
