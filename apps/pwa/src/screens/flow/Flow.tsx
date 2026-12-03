import { useEffect } from 'react';
import { useApp } from '../../store';
import { ContactStep } from '../end/ContactStep';
import { EvidenceStep } from '../end/EvidenceStep';
import { IdentityStep } from '../end/IdentityStep';
import { ReviewStep } from '../end/ReviewStep';
import { Consent } from './Consent';
import { Intro } from './Intro';
import { QuestionStep } from './QuestionStep';
import { SectionStep } from './SectionStep';
import { Urgent } from './Urgent';

export function Flow() {
  const { draft, steps, stepIndex } = useApp();
  const at = draft?.at;

  // Move focus to the new screen's heading so screen readers announce it.
  useEffect(() => {
    document.querySelector<HTMLElement>('[data-autofocus]')?.focus({ preventScroll: true });
  }, [at]);

  const step = steps[stepIndex];
  if (!step) return null;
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
}
