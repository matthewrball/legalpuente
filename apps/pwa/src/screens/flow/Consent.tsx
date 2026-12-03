import { COMMON_CONSENT, tr } from '@legalpuente/schema';
import { instrumentFor } from '../../draft';
import { useApp, useStrings } from '../../store';
import { Actions, ScreenHead } from '../../ui/Frame';
import { Icon } from '@legalpuente/ui/Icon';

/** A typed signature shorter than this is not a name. */
const MIN_NAME = 3;

const S = {
  es: {
    title: 'Su consentimiento',
    lede: 'Usted decide cómo usamos lo que nos cuente. Puede cambiar de opinión más adelante.',
    explain: [
      'Documentamos violaciones a los derechos humanos cometidas en Nicaragua para denunciarlas ante organismos internacionales y preservar la memoria de lo ocurrido.',
      'Su participación es voluntaria. Puede detenerse o no responder cualquier pregunta, sin ninguna consecuencia.',
      'Su nombre se guarda cifrado y separado de su relato. Solo usaremos la información para lo que usted autorice.',
      'No podemos garantizar resultados ni que el Estado de Nicaragua no se entere de una denuncia, aunque protegeremos su identidad.',
      'Si lo necesita, podemos ponerle en contacto con apoyo psicológico, médico o jurídico.',
    ],
    usesTitle: 'Usos de la información',
    yes: 'Sí',
    no: 'No',
    required:
      'Sin el uso interno no podemos documentar su caso. Si prefiere no autorizarlo, puede salir ahora; nada se ha enviado.',
    signTitle: 'Firma',
    signLabel: 'Escriba su nombre completo',
    signHelp:
      'Al escribir su nombre, usted confirma que leyó lo anterior y da su consentimiento con las respuestas que marcó. Su nombre se cifra en este teléfono y se guarda separado de su relato.',
    signedOn: (date: string) => `Firmado el ${date}`,
    pending: 'Para continuar, responda Sí o No a cada uso y escriba su nombre.',
    sign: 'Firmar y continuar',
  },
  en: {
    title: 'Your consent',
    lede: 'You decide how we use what you tell us. You can change your mind later.',
    explain: [
      'We document human rights violations committed in Nicaragua to report them to international bodies and preserve the memory of what happened.',
      'Taking part is voluntary. You can stop or decline any question, with no consequence.',
      'Your name is encrypted and kept separate from your account. We will only use the information for what you authorize.',
      'We cannot guarantee results, or that the Nicaraguan state will not learn of a complaint, but we will protect your identity.',
      'If you need it, we can put you in touch with psychological, medical or legal support.',
    ],
    usesTitle: 'Uses of the information',
    yes: 'Yes',
    no: 'No',
    required:
      'Without internal use we cannot document your case. If you prefer not to authorize it, you can leave now; nothing has been sent.',
    signTitle: 'Signature',
    signLabel: 'Type your full name',
    signHelp:
      'By typing your name, you confirm that you read the above and give your consent with the answers you marked. Your name is encrypted on this phone and kept separate from your account.',
    signedOn: (date: string) => `Signed on ${date}`,
    pending: 'To continue, answer Yes or No for each use and type your name.',
    sign: 'Sign and continue',
  },
};

export function Consent() {
  const { locale, draft, updateDraft, next, back } = useApp();
  const s = useStrings(S);
  if (!draft) return null;
  const instrument = instrumentFor(draft);
  const internal = draft.consent[COMMON_CONSENT.internalUse.id];
  const allAnswered = instrument.consent.every((item) => draft.consent[item.id] !== undefined);
  const name = draft.consentSignature?.name ?? '';
  const ready = internal === true && allAnswered && name.trim().length >= MIN_NAME;

  // Changing any answer voids the signature: the person re-signs what they now agree to.
  const set = (id: string, value: boolean) =>
    updateDraft((d) => ({
      ...d,
      consent: { ...d.consent, [id]: value },
      consentSignature: d.consentSignature && d.consent[id] !== value ? { ...d.consentSignature, signedAt: null } : d.consentSignature,
    }));
  // Any change to the name voids the previous signing time; it is stamped again on "Firmar y continuar".
  const setName = (value: string) => updateDraft((d) => ({ ...d, consentSignature: { name: value, signedAt: null } }));
  const sign = () => {
    updateDraft((d) => ({
      ...d,
      consentSignature: { name: name.trim(), signedAt: d.consentSignature?.signedAt ?? new Date().toISOString() },
    }));
    next();
  };

  const signedAt = draft.consentSignature?.signedAt;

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
          <h2 className="caps consent-head">{s.usesTitle}</h2>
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
          <div className="perf" aria-hidden="true" />
          <h2 className="caps consent-head">{s.signTitle}</h2>
          <label className="label" htmlFor="consent-name">
            {s.signLabel}
          </label>
          <input
            id="consent-name"
            className="field signature"
            type="text"
            autoComplete="off"
            autoCapitalize="words"
            spellCheck={false}
            value={name}
            onChange={(e) => setName(e.target.value)}
            aria-describedby="consent-name-help"
          />
          <p id="consent-name-help" className="help signature-help">
            {s.signHelp}
          </p>
          {signedAt ? (
            <p className="caps carbon num signature-date">
              <Icon name="check" small />
              {s.signedOn(new Date(signedAt).toLocaleDateString(locale, { day: 'numeric', month: 'short', year: 'numeric' }))}
            </p>
          ) : null}
        </section>
        <p className="note consent-pending" role="status" hidden={ready}>
          {s.pending}
        </p>
      </div>
      <Actions onBack={back} onNext={sign} nextDisabled={!ready} nextLabel={s.sign} />
    </main>
  );
}
