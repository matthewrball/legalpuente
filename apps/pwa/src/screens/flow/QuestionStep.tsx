import { tr, type Answer, type Question, type QuestionTag, type Section } from '@legalpuente/schema';
import { questionCount } from '../../draft';
import { QuestionInput } from '../../inputs/QuestionInput';
import { useApp, useStrings } from '../../store';
import { Actions } from '../../ui/Frame';
import { Wallet } from './Wallet';

type DeclineReason = Extract<Answer, { kind: 'declined' }>['reason'];

const S = {
  es: {
    tags: { legal: 'Relevancia jurídica', health: 'Salud', sensitive: 'Tema delicado' } satisfies Record<QuestionTag, string>,
    declines: { dont_know: 'No sé', dont_remember: 'No recuerdo', prefer_not: 'Prefiero no responder' } satisfies Record<
      DeclineReason,
      string
    >,
    declineGroup: 'Otras respuestas',
    position: 'Pregunta',
    of: 'de',
    skip: 'Saltar',
  },
  en: {
    tags: { legal: 'Legally relevant', health: 'Health', sensitive: 'Sensitive topic' } satisfies Record<QuestionTag, string>,
    declines: { dont_know: 'I don’t know', dont_remember: 'I don’t remember', prefer_not: 'I prefer not to answer' } satisfies Record<
      DeclineReason,
      string
    >,
    declineGroup: 'Other answers',
    position: 'Question',
    of: 'of',
    skip: 'Skip',
  },
};

const REASONS: DeclineReason[] = ['dont_know', 'dont_remember', 'prefer_not'];

/** Source numbering ("D.1", "B.5") is shown; descriptive refs for unnumbered grid rows are not. */
const isNumberedRef = (ref: string) => /^[A-Z]+\.\d+$/.test(ref);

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
  const declined = value?.kind === 'declined' ? value.reason : null;
  const total = questionCount(steps);

  return (
    <main className="screen">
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
          <div className="declines" role="group" aria-label={s.declineGroup}>
            {REASONS.map((reason) => (
              <button
                key={reason}
                type="button"
                className="btn btn-quiet"
                aria-pressed={declined === reason}
                onClick={() => setAnswer(question.id, declined === reason ? undefined : { kind: 'declined', reason })}
              >
                {s.declines[reason]}
              </button>
            ))}
          </div>
        </article>
      </Wallet>
      <Actions onBack={back} onNext={next} nextLabel={value ? undefined : s.skip} />
    </main>
  );
}
