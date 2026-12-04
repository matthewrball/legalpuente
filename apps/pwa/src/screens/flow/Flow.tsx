import { Icon } from '@legalpuente/ui/Icon';
import { useEffect } from 'react';
import { recoverRecordings } from '../../dictation/recovery';
import { useApp, useStrings } from '../../store';
import { ContactStep } from '../end/ContactStep';
import { EvidenceStep } from '../end/EvidenceStep';
import { IdentityStep } from '../end/IdentityStep';
import { ReviewStep } from '../end/ReviewStep';
import { Consent } from './Consent';
import { Intro } from './Intro';
import { QuestionStep } from './QuestionStep';
import { SectionStep } from './SectionStep';
import { Urgent } from './Urgent';
import { setReturnToReview, useReturnToReview } from './reviewReturn';

const S = {
  es: { backToReview: 'Volver a la revisión' },
  en: { backToReview: 'Back to review' },
};

export function Flow() {
  const { draft, steps, stepIndex, goTo, readEvidence, putEvidence, removeEvidence, updateDraft } = useApp();
  const s = useStrings(S);
  const returning = useReturnToReview();
  const at = draft?.at;

  // Move focus to the new screen's heading so screen readers announce it.
  useEffect(() => {
    document.querySelector<HTMLElement>('[data-autofocus]')?.focus({ preventScroll: true });
  }, [at]);

  // Recordings cut short by a crash or reload become evidence files as soon as the draft is open again.
  const openRecordings = draft?.recordings;
  useEffect(() => {
    if (!openRecordings?.length) return;
    void recoverRecordings(openRecordings, { read: readEvidence, put: putEvidence, remove: removeEvidence, updateDraft });
    // Once per opened draft; takes still being recorded in this page are skipped through `activeRecordings`.
  }, [draft?.id]);

  const step = steps[stepIndex];
  useEffect(() => {
    if (step?.kind === 'review') setReturnToReview(false);
  }, [step?.kind]);
  useEffect(() => () => setReturnToReview(false), []);

  if (!step) return null;
  const screen = (() => {
    switch (step.kind) {
      case 'intro':
        return <Intro />;
      case 'consent':
        return <Consent />;
      case 'urgent':
        return <Urgent />;
      case 'section':
        return <SectionStep section={step.section} />;
      case 'question':
        return (
          <QuestionStep
            key={step.question.id}
            section={step.section}
            question={step.question}
            number={step.number}
            firstInSection={step.firstInSection}
          />
        );
      case 'identity':
        return <IdentityStep />;
      case 'contact':
        return <ContactStep />;
      case 'evidence':
        return <EvidenceStep />;
      case 'review':
        return <ReviewStep />;
    }
  })();

  return (
    <>
      {returning && step.kind !== 'review' ? (
        <div className="flow-return">
          <button type="button" className="btn btn-primary btn-block" onClick={() => goTo('review')}>
            <Icon name="back" />
            {s.backToReview}
          </button>
        </div>
      ) : null}
      {screen}
    </>
  );
}
