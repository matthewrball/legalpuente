import { COMMON_CONSENT, tr } from '@legalpuente/schema';
import { instrumentFor } from '../../draft';
import { useApp, useStrings } from '../../store';
import { Actions, ScreenHead } from '../../ui/Frame';

const S = {
  es: {
    title: 'Su consentimiento',
    lede: 'Usted decide cómo usamos lo que nos cuente. Puede cambiar de opinión más adelante.',
    explain: [
      'Documentamos violaciones a los derechos humanos cometidas en Nicaragua para denunciarlas ante organismos internacionales y preservar la memoria de lo ocurrido.',
      'Su participación es voluntaria. Puede detenerse o no responder cualquier pregunta, sin ninguna consecuencia.',
      'Su nombre, si lo da, se guarda separado de su relato. Solo usaremos la información para lo que usted autorice.',
      'No podemos garantizar resultados ni que el Estado de Nicaragua no se entere de una denuncia, aunque protegeremos su identidad.',
      'Si lo necesita, podemos ponerle en contacto con apoyo psicológico, médico o jurídico.',
    ],
    yes: 'Sí',
    no: 'No',
    required:
      'Sin el uso interno no podemos documentar su caso. Si prefiere no autorizarlo, puede salir ahora; nada se ha enviado.',
  },
  en: {
    title: 'Your consent',
    lede: 'You decide how we use what you tell us. You can change your mind later.',
    explain: [
      'We document human rights violations committed in Nicaragua to report them to international bodies and preserve the memory of what happened.',
      'Taking part is voluntary. You can stop or decline any question, with no consequence.',
      'Your name, if you give it, is kept separate from your account. We will only use the information for what you authorize.',
      'We cannot guarantee results, or that the Nicaraguan state will not learn of a complaint, but we will protect your identity.',
      'If you need it, we can put you in touch with psychological, medical or legal support.',
    ],
    yes: 'Yes',
    no: 'No',
    required:
      'Without internal use we cannot document your case. If you prefer not to authorize it, you can leave now; nothing has been sent.',
  },
};

export function Consent() {
  const { locale, draft, updateDraft, next, back } = useApp();
  const s = useStrings(S);
  if (!draft) return null;
  const instrument = instrumentFor(draft);
  const internal = draft.consent[COMMON_CONSENT.internalUse.id];

  const set = (id: string, value: boolean) => updateDraft((d) => ({ ...d, consent: { ...d.consent, [id]: value } }));

  return (
    <main className="screen">
      <ScreenHead title={s.title} lede={s.lede} />
      <div className="coupons">
        <section className="coupon coupon-body">
          <ol className="explain">
            {s.explain.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ol>
          <div className="perf" aria-hidden="true" />
          <ul className="consent-list" role="list">
            {instrument.consent.map((item) => {
              const value = draft.consent[item.id];
              const labelId = `consent-${item.id}`;
              return (
                <li key={item.id} className="consent-row">
                  <span id={labelId} className="consent-label">
                    {tr(item.label, locale)}
                  </span>
                  <div className="yesno" role="radiogroup" aria-labelledby={labelId}>
                    <button type="button" role="radio" aria-checked={value === true} onClick={() => set(item.id, true)}>
                      {s.yes}
                    </button>
                    <button type="button" role="radio" aria-checked={value === false} onClick={() => set(item.id, false)}>
                      {s.no}
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
          <p className="form-error" role="alert" hidden={internal !== false}>
            {s.required}
          </p>
        </section>
      </div>
      <Actions onBack={back} onNext={next} nextDisabled={internal !== true} />
    </main>
  );
}
