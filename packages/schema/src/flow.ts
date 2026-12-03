import type { Answers } from './contract';
import type { Condition, Instrument, Question, Section } from './instrument';

export function isRespondentQuestion(question: Question): boolean {
  return (question.audience ?? 'respondent') === 'respondent';
}

/**
 * Sections and questions shown in the self-service PWA: staff-only material removed, empty sections dropped,
 * and interviewer-facing section titles replaced by `respondentTitle`.
 */
export function respondentSections(instrument: Instrument): Section[] {
  const sections: Section[] = [];
  for (const section of instrument.sections) {
    if ((section.audience ?? 'respondent') !== 'respondent') continue;
    const questions = section.questions.filter(isRespondentQuestion);
    if (questions.length > 0) sections.push({ ...section, title: section.respondentTitle ?? section.title, questions });
  }
  return sections;
}

export function conditionHolds(condition: Condition, answers: Answers): boolean {
  if ('any' in condition) return condition.any.some((c) => conditionHolds(c, answers));
  const answer = answers[condition.question];
  if ('answered' in condition) return answer !== undefined && answer.kind !== 'declined';
  return answer?.kind === 'choice' && answer.values.includes(condition.is);
}

export function isVisible(question: Question, answers: Answers): boolean {
  return question.showIf === undefined || conditionHolds(question.showIf, answers);
}
