import type { ContactChannel, IdentityPayload } from '@legalpuente/schema';
import { useId, useState } from 'react';
import { useApp, useStrings } from '../../store';
import { Actions, ScreenHead } from '../../ui/Frame';
import { Icon } from '@legalpuente/ui/Icon';
import { CHANNEL_LABELS } from './common';
import './end.css';

type Handle = keyof IdentityPayload['contact'] & ContactChannel;
/** Ways to hear back that the PWA offers. Each needs a handle, kept in the encrypted identity sheet. */
const OFFERED: readonly Handle[] = ['signal', 'whatsapp', 'sms', 'email'];

const S = {
  es: {
    title: '¿Cómo quiere saber de su caso?',
    lede: 'Elija una o varias formas, o ninguna. Le escribiremos solo por los medios que marque.',
    legend: 'Formas de recibir noticias',
    fields: {
      email: { label: 'Su correo', placeholder: 'nombre@correo.com', missing: 'Escriba su correo o desmarque esta opción.' },
      signal: { label: 'Su número o usuario de Signal', placeholder: '+505 …', missing: 'Escriba su número o usuario de Signal, o desmarque esta opción.' },
      whatsapp: { label: 'Su número de WhatsApp', placeholder: '+505 …', missing: 'Escriba su número de WhatsApp o desmarque esta opción.' },
      sms: { label: 'Su número para mensajes de texto', placeholder: '+505 …', missing: 'Escriba su número o desmarque esta opción.' },
    } satisfies Record<Handle, { label: string; placeholder: string; missing: string }>,
    smsHelp: 'Los mensajes de texto no van cifrados. Úselo solo si el teléfono no está vigilado.',
    encrypted: 'Su correo y sus números se cifran en este teléfono. Solo el equipo autorizado puede verlos.',
    noDetails: 'Los mensajes nunca incluyen detalles de su caso.',
  },
  en: {
    title: 'How would you like to hear about your case?',
    lede: 'Choose one or more ways, or none. We will only write to you through the ones you tick.',
    legend: 'Ways to hear back',
    fields: {
      email: { label: 'Your email', placeholder: 'name@email.com', missing: 'Enter your email or untick this option.' },
      signal: { label: 'Your Signal number or username', placeholder: '+505 …', missing: 'Enter your Signal number or username, or untick this option.' },
      whatsapp: { label: 'Your WhatsApp number', placeholder: '+505 …', missing: 'Enter your WhatsApp number or untick this option.' },
      sms: { label: 'Your number for text messages', placeholder: '+505 …', missing: 'Enter your number or untick this option.' },
    } satisfies Record<Handle, { label: string; placeholder: string; missing: string }>,
    smsHelp: 'Text messages are not encrypted. Use this only if the phone is not monitored.',
    encrypted: 'Your email and numbers are encrypted on this phone. Only the authorized team can see them.',
    noDetails: 'Messages never include details of your case.',
  },
};

export function ContactStep() {
  const { draft, updateDraft, next, back } = useApp();
  const s = useStrings(S);
  const labels = useStrings(CHANNEL_LABELS);
  const id = useId();
  const [showErrors, setShowErrors] = useState(false);
  if (!draft) return null;

  const channels = draft.contactChannels;
  const contact = draft.identity.contact;
  const missing = OFFERED.filter((h) => channels.includes(h) && !contact[h]?.trim());

  function toggle(channel: Handle, on: boolean) {
    updateDraft((d) => {
      const chosen = new Set(d.contactChannels);
      if (on) chosen.add(channel);
      else chosen.delete(channel);
      const nextContact = { ...d.identity.contact };
      // Unticking a channel drops its handle so it is never sent.
      if (!on) delete nextContact[channel];
      return {
        ...d,
        // Retired channels (in_app, push) from older drafts are dropped here.
        contactChannels: OFFERED.filter((c) => chosen.has(c)),
        identity: { ...d.identity, contact: nextContact },
      };
    });
  }

  function setHandle(handle: Handle, value: string) {
    updateDraft((d) => ({
      ...d,
      identity: { ...d.identity, contact: { ...d.identity.contact, [handle]: value || undefined } },
    }));
  }

  function onNext() {
    if (missing.length > 0) {
      setShowErrors(true);
      document.getElementById(`${id}-${missing[0]}`)?.focus();
      return;
    }
    // Retired channels from drafts saved before they were removed are not sent.
    if (channels.some((c) => !(OFFERED as readonly string[]).includes(c))) {
      updateDraft((d) => ({ ...d, contactChannels: OFFERED.filter((c) => d.contactChannels.includes(c)) }));
    }
    next();
  }

  return (
    <div className="screen end">
      <ScreenHead title={s.title} lede={s.lede} small />
      <div className="coupons">
        <section className="coupon">
          <div className="coupon-body">
            <fieldset>
              <legend className="sr-only">{s.legend}</legend>
              <ul className="options end-list">
                {OFFERED.map((channel) => {
                  const checked = channels.includes(channel);
                  const fieldId = `${id}-${channel}`;
                  const errorId = `${fieldId}-error`;
                  const invalid = showErrors && missing.includes(channel);
                  const phone = channel === 'whatsapp' || channel === 'sms';
                  return (
                    <li key={channel}>
                      <label className="option" data-checked={checked}>
                        <input type="checkbox" checked={checked} onChange={(e) => toggle(channel, e.target.checked)} />
                        <span className="end-opt">
                          <span className="end-opt-title">{labels[channel]}</span>
                          {channel === 'sms' ? <span className="help">{s.smsHelp}</span> : null}
                        </span>
                      </label>
                      {checked ? (
                        <div className="end-reveal">
                          <label className="label" htmlFor={fieldId}>
                            {s.fields[channel].label}
                          </label>
                          <input
                            id={fieldId}
                            className="field"
                            type={channel === 'email' ? 'email' : phone ? 'tel' : 'text'}
                            inputMode={channel === 'email' ? 'email' : phone ? 'tel' : 'text'}
                            autoComplete="off"
                            autoCapitalize="none"
                            spellCheck={false}
                            placeholder={s.fields[channel].placeholder}
                            value={contact[channel] ?? ''}
                            aria-invalid={invalid || undefined}
                            aria-describedby={invalid ? errorId : undefined}
                            onChange={(e) => setHandle(channel, e.target.value)}
                          />
                          {invalid ? (
                            <p id={errorId} className="end-error">
                              <Icon name="alert" small />
                              {s.fields[channel].missing}
                            </p>
                          ) : null}
                        </div>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            </fieldset>
            <div className="perf" aria-hidden="true" />
            <p className="end-assure">
              <Icon name="lock" small />
              <span>{s.encrypted}</span>
            </p>
            <p className="end-assure">
              <Icon name="shield" small />
              <span>{s.noDetails}</span>
            </p>
          </div>
        </section>
      </div>
      <Actions onBack={back} onNext={onNext} />
    </div>
  );
}
