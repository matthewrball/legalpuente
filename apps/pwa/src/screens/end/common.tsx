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

export const CHANNEL_LABELS: Strings<Record<ContactChannel, string>> = {
  es: {
    in_app: 'Consultar aquí con su código y frase',
    push: 'Aviso en este teléfono',
    email: 'Correo electrónico',
    signal: 'Signal',
    whatsapp: 'WhatsApp',
  },
  en: {
    in_app: 'Check here with your code and phrase',
    push: 'Notification on this phone',
    email: 'Email',
    signal: 'Signal',
    whatsapp: 'WhatsApp',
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

const VAPID_KEY: string | undefined = import.meta.env.VITE_VAPID_PUBLIC_KEY || undefined;

/** Push is offered only when the deployment has a VAPID key and the browser supports it. */
export const pushAvailable: boolean =
  Boolean(VAPID_KEY) && typeof window !== 'undefined' && 'PushManager' in window && 'serviceWorker' in navigator;

/**
 * Subscribe this browser to push. Resolves undefined when the person refuses notifications or the service
 * worker is not ready: the in-app status check still works without push.
 */
export async function subscribePush(): Promise<PushSubscriptionJSON | undefined> {
  if (!pushAvailable || !VAPID_KEY) return undefined;
  try {
    const timeout = Promise.withResolvers<never>();
    const timer = setTimeout(() => timeout.reject(new Error('service worker not ready')), 5000);
    const registration = await Promise.race([navigator.serviceWorker.ready, timeout.promise]).finally(() =>
      clearTimeout(timer),
    );
    const existing = await registration.pushManager.getSubscription();
    const subscription =
      existing ??
      (await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: base64UrlToBytes(VAPID_KEY),
      }));
    return subscription.toJSON();
  } catch {
    return undefined;
  }
}

function base64UrlToBytes(text: string): Uint8Array<ArrayBuffer> {
  const base64 = text.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(text.length / 4) * 4, '=');
  return Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
}
