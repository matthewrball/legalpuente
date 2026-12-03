import { useApp, useStrings } from '../../store';
import { Actions, ScreenHead } from '../../ui/Frame';
import { Icon } from '@legalpuente/ui/Icon';

const S = {
  es: {
    title: '¿Su vida o su seguridad, o la de su familia, están en peligro ahora mismo?',
    yes: 'Sí, estamos en peligro ahora',
    no: 'No en este momento',
    yesHelp:
      'Marcaremos su caso como urgente para revisarlo primero. Si es posible, busque un lugar seguro antes de seguir. Cuando hay riesgo grave, se puede pedir a la Comisión Interamericana medidas cautelares de protección; el equipo lo evaluará con usted.',
  },
  en: {
    title: 'Is your life or safety, or your family’s, in danger right now?',
    yes: 'Yes, we are in danger now',
    no: 'Not at the moment',
    yesHelp:
      'We will mark your case as urgent so it is reviewed first. If you can, get to a safe place before continuing. When the risk is serious, the Inter-American Commission can be asked for precautionary protection measures; the team will assess this with you.',
  },
};

export function Urgent() {
  const { draft, updateDraft, next, back } = useApp();
  const s = useStrings(S);
  if (!draft) return null;
  const set = (urgent: boolean) => updateDraft((d) => ({ ...d, urgent }));

  return (
    <main className="screen">
      <ScreenHead title={s.title} small />
      <div className="coupons">
        <div className="coupon coupon-body stack-gap">
          <div className="options" role="radiogroup" aria-label={s.title}>
            {[
              { value: true, label: s.yes },
              { value: false, label: s.no },
            ].map((o) => (
              <label key={String(o.value)} className="option" data-checked={draft.urgent === o.value}>
                <input type="radio" name="urgent" checked={draft.urgent === o.value} onChange={() => set(o.value)} />
                {o.label}
              </label>
            ))}
          </div>
          {draft.urgent ? (
            <p className="callout" role="status">
              <Icon name="shield" />
              <span>{s.yesHelp}</span>
            </p>
          ) : null}
        </div>
      </div>
      <Actions onBack={back} onNext={next} />
    </main>
  );
}
