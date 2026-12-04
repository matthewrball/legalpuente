import { VIOLATION_CATEGORIES, respondentSections, tr, type Question, type QuestionTag, type Section } from '@legalpuente/schema';
import { instrumentFor, questionCount } from '../../draft';
import { QuestionInput } from '../../inputs/QuestionInput';
import { useApp, useStrings } from '../../store';
import { Actions } from '../../ui/Frame';
import { Wallet } from './Wallet';

const S = {
  es: {
    tags: { legal: 'Relevancia jurídica', health: 'Salud', sensitive: 'Tema delicado' } satisfies Record<QuestionTag, string>,
    preferNot: 'Prefiero no responder',
    documenting: 'Está documentando:',
    position: 'Pregunta',
    of: 'de',
    skip: 'Saltar',
  },
  en: {
    tags: { legal: 'Legally relevant', health: 'Health', sensitive: 'Sensitive topic' } satisfies Record<QuestionTag, string>,
    preferNot: 'I prefer not to answer',
    documenting: 'You are documenting:',
    position: 'Question',
    of: 'of',
    skip: 'Skip',
  },
};

/** Source numbering ("D.1", "B.5", split items "B.1a") is shown; descriptive refs for unnumbered grid rows are not. */
const isNumberedRef = (ref: string) => /^[A-Z]+\.\d+[a-z]?$/.test(ref);

export function QuestionStep({
  section,
  question,
  number,
  firstInSection,
}: {
  section: Section;
  question: Question;
  number: number;
  firstInSection: boolean;
}) {
  const { locale, draft, steps, setAnswer, next, back } = useApp();
  const s = useStrings(S);
  if (!draft) return null;
  const value = draft.answers[question.id];
  const declined = value?.kind === 'declined';
  const total = questionCount(steps);
  // Orientation once the account starts: which kind of complaint the person chose on the first screen.
  const firstSection = respondentSections(instrumentFor(draft))[0]?.id === section.id;
  const category = firstSection ? VIOLATION_CATEGORIES.find((c) => c.id === draft.categoryId) : undefined;

  return (
    <main className="screen">
      {category ? (
        <p className="flow-orient">
          <span className="on-navy-2">{s.documenting}</span> <b>{tr(category.label, locale)}</b>
        </p>
      ) : null}
      <Wallet current={section.id}>
        <article className="coupon coupon-body enter" key={question.id} aria-labelledby={`${question.id}-prompt`}>
          <div className="coupon-head">
            <span className="caps">
              {section.id} · {tr(section.title, locale)}
            </span>
            <span className="caps ink-2 num" aria-label={`${s.position} ${number} ${s.of} ${total}`}>
              <b className="carbon">{number}</b> / {total}
            </span>
          </div>
          <div className="perf" aria-hidden="true" />
          {/* Sections without a permission gate show their introduction on their first question. */}
          {firstInSection && !section.sensitive && section.intro ? (
            <p className="help section-intro">{tr(section.intro, locale)}</p>
          ) : null}
          {isNumberedRef(question.ref) || question.tags?.length ? (
            <div className="q-meta">
              {isNumberedRef(question.ref) ? <span className="ref carbon num">{question.ref}</span> : null}
              {question.tags?.map((tag) => (
                <span key={tag} className="chip">
                  {s.tags[tag]}
                </span>
              ))}
            </div>
          ) : null}
          <h1 id={`${question.id}-prompt`} className="prompt" tabIndex={-1} data-autofocus>
            {tr(question.prompt, locale)}
          </h1>
          {question.help ? <p className="help q-help">{tr(question.help, locale)}</p> : null}
          <div className="q-input">
            <QuestionInput question={question} value={value} onChange={(a) => setAnswer(question.id, a)} />
          </div>
          {question.declinable !== false ? (
            <div className="declines">
              <button
                type="button"
                className="btn btn-quiet"
                aria-pressed={declined}
                onClick={() => setAnswer(question.id, declined ? undefined : { kind: 'declined', reason: 'prefer_not' })}
              >
                {s.preferNot}
              </button>
            </div>
          ) : null}
        </article>
      </Wallet>
      <Actions onBack={back} onNext={next} nextLabel={value ? undefined : s.skip} />
    </main>
  );
}
