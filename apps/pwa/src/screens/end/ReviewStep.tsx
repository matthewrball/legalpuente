import { isVisible, respondentSections, tr, type Section } from '@legalpuente/schema';
import { useMemo } from 'react';
import { instrumentFor, type Draft } from '../../draft';
import { useApp, useStrings } from '../../store';
import { Actions, ScreenHead } from '../../ui/Frame';
import { Icon } from '@legalpuente/ui/Icon';
import { setReturnToReview } from '../flow/reviewReturn';
import { CHANNEL_LABELS } from './common';
import './end.css';

const S = {
  es: {
    title: 'Revise antes de enviar',
    lede: 'Nada se ha enviado todavía. Toque una parte para cambiarla.',
    sectionsLabel: 'Partes del relato',
    answered: (n: number) => (n === 1 ? '1 respondida' : `${n} respondidas`),
    declined: (n: number) => (n === 1 ? '1 declinada' : `${n} declinadas`),
    skipped: (n: number) => (n === 1 ? '1 en blanco' : `${n} en blanco`),
    sectionDeclined: 'Prefirió no entrar',
    detailsLabel: 'Sus datos y envío',
    identity: 'Identidad',
    anonymous: 'Solo su firma de consentimiento',
    shared: 'Con nombre o contacto',
    consent: 'Consentimiento',
    signedBy: (name: string) => `Firmado por ${name}`,
    unsigned: 'Falta firmar',
    contact: 'Noticias',
    noChannels: 'No pidió noticias',
    evidence: 'Pruebas',
    evidenceCount: (n: number) => (n === 0 ? 'Ninguna' : n === 1 ? '1 archivo' : `${n} archivos`),
    urgent: 'Urgencia',
    urgentYes: 'Necesita ayuda urgente',
    urgentNo: 'No urgente',
    urgentUnknown: 'Sin responder',
    edit: 'Cambiar',
    submit: 'Continuar al envío',
  },
  en: {
    title: 'Review before sending',
    lede: 'Nothing has been sent yet. Tap a part to change it.',
    sectionsLabel: 'Parts of your account',
    answered: (n: number) => `${n} answered`,
    declined: (n: number) => `${n} declined`,
    skipped: (n: number) => `${n} blank`,
    sectionDeclined: 'Chose not to enter',
    detailsLabel: 'Your details and delivery',
    identity: 'Identity',
    anonymous: 'Only your consent signature',
    shared: 'With name or contact',
    consent: 'Consent',
    signedBy: (name: string) => `Signed by ${name}`,
    unsigned: 'Needs your signature',
    contact: 'Updates',
    noChannels: 'No updates requested',
    evidence: 'Evidence',
    evidenceCount: (n: number) => (n === 0 ? 'None' : n === 1 ? '1 file' : `${n} files`),
    urgent: 'Urgency',
    urgentYes: 'Needs urgent help',
    urgentNo: 'Not urgent',
    urgentUnknown: 'Not answered',
    edit: 'Change',
    submit: 'Continue to send',
  },
};

interface Tally {
  section: Section;
  answered: number;
  declined: number;
  skipped: number;
  sectionDeclined: boolean;
}

function tally(draft: Draft): Tally[] {
  return respondentSections(instrumentFor(draft)).map((section) => {
    const sectionDeclined = draft.declinedSections.includes(section.id);
    let answered = 0;
    let declined = 0;
    let skipped = 0;
    if (!sectionDeclined) {
      for (const q of section.questions) {
        if (!isVisible(q, draft.answers)) continue;
        const answer = draft.answers[q.id];
        if (!answer) skipped += 1;
        else if (answer.kind === 'declined') declined += 1;
        else answered += 1;
      }
    }
    return { section, answered, declined, skipped, sectionDeclined };
  });
}

export function ReviewStep() {
  const { draft, goTo, back, show, locale } = useApp();
  const s = useStrings(S);
  const channels = useStrings(CHANNEL_LABELS);
  const tallies = useMemo(() => (draft ? tally(draft) : []), [draft]);
  if (!draft) return null;

  // Jumping to a part to change it keeps a "Volver a la revisión" button on every screen until back here.
  const edit = (key: string) => {
    setReturnToReview(true);
    goTo(key);
  };

  const details = [
    {
      key: 'consent',
      label: s.consent,
      value: draft.consentSignature?.signedAt ? s.signedBy(draft.consentSignature.name) : s.unsigned,
    },
    { key: 'identity', label: s.identity, value: draft.shareIdentity ? s.shared : s.anonymous },
    {
      key: 'contact',
      label: s.contact,
      value: draft.contactChannels.length > 0 ? draft.contactChannels.map((c) => channels[c]).join(' · ') : s.noChannels,
    },
    { key: 'evidence', label: s.evidence, value: s.evidenceCount(draft.evidence.length) },
    {
      key: 'urgent',
      label: s.urgent,
      value: draft.urgent === true ? s.urgentYes : draft.urgent === false ? s.urgentNo : s.urgentUnknown,
    },
  ];

  return (
    <div className="screen end">
      <ScreenHead title={s.title} lede={s.lede} small />
      <div className="coupons">
        <section className="coupon" aria-labelledby="review-sections">
          <h2 id="review-sections" className="caps ink-2 end-coupon-cap">
            {s.sectionsLabel}
          </h2>
          <ul className="end-rows-list">
            {tallies.map((t) => (
              <li key={t.section.id}>
                <button type="button" className="end-review-row" onClick={() => edit(`section:${t.section.id}`)}>
                  <span className="end-letter carbon" aria-hidden="true">
                    {t.section.id}
                  </span>
                  <span className="end-review-main">
                    <span className="end-review-title">
                      <span className="sr-only">{t.section.id}. </span>
                      {tr(t.section.title, locale)}
                    </span>
                    <span className="end-review-meta">
                      {t.sectionDeclined ? (
                        <span className="stamp">{s.sectionDeclined}</span>
                      ) : (
                        <>
                          <span className="num">{s.answered(t.answered)}</span>
                          {t.declined > 0 ? <span className="stamp num">{s.declined(t.declined)}</span> : null}
                          {t.skipped > 0 ? <span className="num">{s.skipped(t.skipped)}</span> : null}
                        </>
                      )}
                    </span>
                  </span>
                  <Icon name="chevron" small />
                </button>
              </li>
            ))}
          </ul>
        </section>

        <section className="coupon" aria-labelledby="review-details">
          <h2 id="review-details" className="caps ink-2 end-coupon-cap">
            {s.detailsLabel}
          </h2>
          <ul className="end-rows-list">
            {details.map((d) => (
              <li key={d.key}>
                <button type="button" className="end-review-row" onClick={() => edit(d.key)}>
                  <span className="end-review-main">
                    <span className="caps ink-2">{d.label}</span>
                    <span className="end-review-value">{d.value}</span>
                  </span>
                  <span className="sr-only">{s.edit}</span>
                  <Icon name="chevron" small />
                </button>
              </li>
            ))}
          </ul>
        </section>
      </div>
      <Actions onBack={back} onNext={() => show({ name: 'finish' })} nextLabel={s.submit} />
    </div>
  );
}
