import { tr, type Section } from '@legalpuente/schema';
import { stepIndexOf, stepKey, stepsFor } from '../../draft';
import { useApp, useStrings } from '../../store';
import { Actions } from '../../ui/Frame';
import { Icon } from '@legalpuente/ui/Icon';
import { Wallet } from './Wallet';

const S = {
  es: {
    section: (id: string) => `Sección ${id}`,
    count: (n: number) => (n === 1 ? '1 pregunta' : `${n} preguntas`),
    sensitive: 'Esta parte trata temas delicados. Puede responderla ahora, más tarde o no responderla.',
    answer: 'Responder esta parte',
    skip: 'Ahora no, saltar esta parte',
    skippedNote: 'Usted decidió no responder esta parte por ahora.',
    reopen: 'Responderla ahora',
  },
  en: {
    section: (id: string) => `Section ${id}`,
    count: (n: number) => (n === 1 ? '1 question' : `${n} questions`),
    sensitive: 'This part covers sensitive topics. You can answer it now, later, or not at all.',
    answer: 'Answer this part',
    skip: 'Not now, skip this part',
    skippedNote: 'You chose not to answer this part for now.',
    reopen: 'Answer it now',
  },
};

export function SectionStep({ section }: { section: Section }) {
  const { locale, draft, updateDraft, next, back } = useApp();
  const s = useStrings(S);
  if (!draft) return null;
  const skipped = draft.declinedSections.includes(section.id);

  // Decline and move on in one update: the next screen is computed from the steps without this section.
  const skip = () => {
    updateDraft((d) => {
      const declined = { ...d, declinedSections: [...d.declinedSections, section.id] };
      const steps = stepsFor(declined);
      const after = steps[stepIndexOf(steps, `section:${section.id}`) + 1];
      return { ...declined, at: after ? stepKey(after) : declined.at };
    });
    window.scrollTo({ top: 0 });
  };
  const reopen = () => updateDraft((d) => ({ ...d, declinedSections: d.declinedSections.filter((id) => id !== section.id) }));

  return (
    <main className="screen">
      <Wallet current={section.id}>
        <article className="coupon coupon-body enter" key={section.id}>
          <div className="coupon-head">
            <span className="caps">{s.section(section.id)}</span>
            <span className="caps ink-2 num">{s.count(section.questions.length)}</span>
          </div>
          <div className="perf" aria-hidden="true" />
          <h1 className="section-title" tabIndex={-1} data-autofocus>
            <span className="carbon">{section.id}</span> {tr(section.title, locale)}
          </h1>
          {section.intro ? <p className="help">{tr(section.intro, locale)}</p> : null}
          {skipped ? (
            <div className="stack-gap section-note">
              <p className="help">{s.skippedNote}</p>
              <button type="button" className="btn btn-line" onClick={reopen}>
                {s.reopen}
              </button>
            </div>
          ) : section.sensitive ? (
            <div className="stack-gap section-note">
              <p className="callout">
                <Icon name="shield" />
                <span>{s.sensitive}</span>
              </p>
              <button type="button" className="btn btn-quiet" onClick={skip}>
                {s.skip}
              </button>
            </div>
          ) : null}
        </article>
      </Wallet>
      <Actions onBack={back} onNext={next} nextLabel={section.sensitive && !skipped ? s.answer : undefined} />
    </main>
  );
}
