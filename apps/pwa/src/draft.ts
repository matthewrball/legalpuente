import {
  INSTRUMENTS,
  VIOLATION_CATEGORIES,
  isVisible,
  respondentSections,
  type Answers,
  type ContactChannel,
  type IdentityPayload,
  type Instrument,
  type Locale,
  type Question,
  type Section,
} from '@legalpuente/schema';
import type { DraftEvidence } from './evidence';

/** An unfinished testimony. Persisted encrypted in the vault; never sent until the person submits. */
export interface Draft {
  id: string;
  categoryId: string;
  locale: Locale;
  startedAt: string;
  /** Consent item id → granted. */
  consent: Record<string, boolean>;
  /** Typed-name signature on the consent page. `signedAt` is stamped when the person signs and continues. */
  consentSignature: { name: string; signedAt: string | null } | null;
  /** null until the person answers the safety question. */
  urgent: boolean | null;
  answers: Answers;
  /** Sensitive sections the person chose not to enter. */
  declinedSections: string[];
  /** null = not asked yet; false = stays anonymous. */
  shareIdentity: boolean | null;
  identity: IdentityPayload;
  contactChannels: ContactChannel[];
  evidence: DraftEvidence[];
  /** Key of the step the person is on (see stepKey). */
  at: string;
}

export function newDraft(categoryId: string, locale: Locale): Draft {
  return {
    id: crypto.randomUUID(),
    categoryId,
    locale,
    startedAt: new Date().toISOString(),
    consent: {},
    consentSignature: null,
    urgent: null,
    answers: {},
    declinedSections: [],
    shareIdentity: null,
    identity: { answers: {}, contact: {} },
    contactChannels: ['in_app'],
    evidence: [],
    at: 'intro',
  };
}

export function instrumentFor(draft: Pick<Draft, 'categoryId'>): Instrument {
  const category = VIOLATION_CATEGORIES.find((c) => c.id === draft.categoryId);
  if (!category) throw new Error(`unknown category ${draft.categoryId}`);
  return INSTRUMENTS[category.instrument];
}

export type Step =
  | { kind: 'intro' }
  | { kind: 'consent' }
  | { kind: 'urgent' }
  | { kind: 'section'; section: Section; index: number }
  | { kind: 'question'; section: Section; question: Question; number: number }
  | { kind: 'identity' }
  | { kind: 'contact' }
  | { kind: 'evidence' }
  | { kind: 'review' };

export function stepKey(step: Step): string {
  switch (step.kind) {
    case 'section':
      return `section:${step.section.id}`;
    case 'question':
      return `q:${step.question.id}`;
    default:
      return step.kind;
  }
}

/**
 * The ordered screens for this draft. Recomputed on every change: conditional questions appear or disappear
 * with the answers, and a declined sensitive section collapses to its gate.
 */
export function stepsFor(draft: Draft): Step[] {
  const steps: Step[] = [{ kind: 'intro' }, { kind: 'consent' }, { kind: 'urgent' }];
  let number = 0;
  respondentSections(instrumentFor(draft)).forEach((section, index) => {
    steps.push({ kind: 'section', section, index });
    if (draft.declinedSections.includes(section.id)) return;
    for (const question of section.questions) {
      if (!isVisible(question, draft.answers)) continue;
      number += 1;
      steps.push({ kind: 'question', section, question, number });
    }
  });
  steps.push({ kind: 'identity' }, { kind: 'contact' }, { kind: 'evidence' }, { kind: 'review' });
  return steps;
}

export function questionCount(steps: readonly Step[]): number {
  return steps.reduce((n, s) => (s.kind === 'question' ? n + 1 : n), 0);
}
