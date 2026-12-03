import { CONTACT_CHANNELS, type ContactChannel, type IdentityPayload } from '@legalpuente/schema';
import { useId, useState } from 'react';
import { useApp, useStrings } from '../../store';
import { Actions, ScreenHead } from '../../ui/Frame';
import { Icon } from '@legalpuente/ui/Icon';
import { CHANNEL_LABELS, pushAvailable } from './common';
import './end.css';

type Handle = keyof IdentityPayload['contact'];
const HANDLES: readonly Handle[] = ['email', 'signal', 'whatsapp'];

const S = {
  es: {
    title: '¿Cómo quiere saber de su caso?',
    lede: 'Elija una o varias formas. Siempre podrá consultar aquí.',
    legend: 'Formas de recibir noticias',
    always: 'Siempre disponible',
    pushHelp: 'Un aviso cuando haya novedades.',
    fields: {
      email: { label: 'Su correo', placeholder: 'nombre@correo.com', missing: 'Escriba su correo o desmarque esta opción.' },
      signal: { label: 'Su número o usuario de Signal', placeholder: '+505 …', missing: 'Escriba su número o usuario de Signal, o desmarque esta opción.' },
      whatsapp: { label: 'Su número de WhatsApp', placeholder: '+505 …', missing: 'Escriba su número de WhatsApp o desmarque esta opción.' },
    },
    encrypted: 'Su correo y sus números se cifran en este teléfono. Solo el equipo autorizado puede verlos.',
    noDetails: 'Los avisos y mensajes nunca incluyen detalles de su caso.',
  },
  en: {
    title: 'How would you like to hear about your case?',
    lede: 'Choose one or more. You can always check here.',
    legend: 'Ways to hear back',
    always: 'Always available',
    pushHelp: 'A notification when there is news.',
    fields: {
      email: { label: 'Your email', placeholder: 'name@email.com', missing: 'Enter your email or untick this option.' },
      signal: { label: 'Your Signal number or username', placeholder: '+505 …', missing: 'Enter your Signal number or username, or untick this option.' },
      whatsapp: { label: 'Your WhatsApp number', placeholder: '+505 …', missing: 'Enter your WhatsApp number or untick this option.' },
    },
    encrypted: 'Your email and numbers are encrypted on this phone. Only the authorized team can see them.',
    noDetails: 'Notifications and messages never include details of your case.',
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
  const offered = CONTACT_CHANNELS.filter((c) => c !== 'push' || pushAvailable);
  const missing = HANDLES.filter((h) => channels.includes(h) && !contact[h]?.trim());

  function toggle(channel: ContactChannel, on: boolean) {
    updateDraft((d) => {
      const chosen = new Set(d.contactChannels);
      if (on) chosen.add(channel);
      else chosen.delete(channel);
      chosen.add('in_app');
      const nextContact = { ...d.identity.contact };
      // Unticking a channel drops its handle so it is never sent.
      if (!on && isHandle(channel)) delete nextContact[channel];
      return {
        ...d,
        contactChannels: CONTACT_CHANNELS.filter((c) => chosen.has(c)),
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
                {offered.map((channel) => {
                  const checked = channels.includes(channel);
                  const fixed = channel === 'in_app';
                  const fieldId = `${id}-${channel}`;
                  const errorId = `${fieldId}-error`;
                  const handle = isHandle(channel) ? channel : null;
                  const invalid = showErrors && handle !== null && missing.includes(handle);
                  return (
                    <li key={channel}>
                      <label className="option" data-checked={checked}>
                        <input
                          type="checkbox"
                          checked={fixed || checked}
                          disabled={fixed}
                          onChange={(e) => toggle(channel, e.target.checked)}
                        />
                        <span className="end-opt">
                          <span className="end-opt-title">{labels[channel]}</span>
                          {fixed ? <span className="help">{s.always}</span> : null}
                          {channel === 'push' ? <span className="help">{s.pushHelp}</span> : null}
                        </span>
                      </label>
                      {handle && checked ? (
                        <div className="end-reveal">
                          <label className="label" htmlFor={fieldId}>
                            {s.fields[handle].label}
                          </label>
                          <input
                            id={fieldId}
                            className="field"
                            type={handle === 'email' ? 'email' : handle === 'whatsapp' ? 'tel' : 'text'}
                            inputMode={handle === 'email' ? 'email' : handle === 'whatsapp' ? 'tel' : 'text'}
                            autoComplete="off"
                            autoCapitalize="none"
                            spellCheck={false}
                            placeholder={s.fields[handle].placeholder}
                            value={contact[handle] ?? ''}
                            aria-invalid={invalid || undefined}
                            aria-describedby={invalid ? errorId : undefined}
                            onChange={(e) => setHandle(handle, e.target.value)}
                          />
                          {invalid ? (
                            <p id={errorId} className="end-error">
                              <Icon name="alert" small />
                              {s.fields[handle].missing}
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

function isHandle(channel: ContactChannel): channel is Handle {
  return (HANDLES as readonly string[]).includes(channel);
}
