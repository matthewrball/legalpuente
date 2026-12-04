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
import type { DraftEvidence, OpenRecording } from './evidence';
import { newConfirmationNumber } from './secret';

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
  /**
   * Voice recordings still being made, or cut short by a crash or reload. Their audio is in the vault in chunks;
   * the flow turns each one into an evidence file (see dictation/recovery.ts). Absent in older drafts.
   */
  recordings?: OpenRecording[];
  /** Key of the step the person is on (see stepKey). */
  at: string;
  /**
   * New case: the confirmation number made on this device when the draft started, kept in the encrypted draft so
   * a retried send reuses it, and shown after sending. Addition: the number of the case it adds to.
   */
  confirmationNumber: string;
  /** True when this draft adds information to a case already sent. */
  addition?: true;
}

/** `addTo`: confirmation number of a case already sent, when the person is adding information to it. */
export function newDraft(categoryId: string, locale: Locale, addTo?: string): Draft {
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
    contactChannels: [],
    evidence: [],
    at: 'intro',
    confirmationNumber: addTo ?? newConfirmationNumber(),
    ...(addTo ? { addition: true as const } : {}),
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
  /** Permission gate before a sensitive section. Other sections start directly at their first question. */
  | { kind: 'section'; section: Section; index: number }
  | { kind: 'question'; section: Section; question: Question; number: number; firstInSection: boolean }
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
 * with the answers, and a declined sensitive section collapses to its gate. Only sensitive sections get a screen
 * of their own (to ask permission); every other screen asks the person something.
 */
export function stepsFor(draft: Draft): Step[] {
  const steps: Step[] = [{ kind: 'intro' }, { kind: 'consent' }, { kind: 'urgent' }];
  let number = 0;
  respondentSections(instrumentFor(draft)).forEach((section, index) => {
    const declined = draft.declinedSections.includes(section.id);
    if (section.sensitive || declined) steps.push({ kind: 'section', section, index });
    if (declined) return;
    let firstInSection = true;
    for (const question of section.questions) {
      if (!isVisible(question, draft.answers)) continue;
      number += 1;
      steps.push({ kind: 'question', section, question, number, firstInSection });
      firstInSection = false;
    }
  });
  steps.push({ kind: 'identity' }, { kind: 'contact' }, { kind: 'evidence' }, { kind: 'review' });
  return steps;
}

/**
 * Position of a step key. `section:X` (used by the section tabs, stubs and review) resolves to the section's
 * first screen, which is its first question when the section has no gate. Unknown keys fall back to the start.
 */
export function stepIndexOf(steps: readonly Step[], at: string): number {
  const exact = steps.findIndex((s) => stepKey(s) === at);
  if (exact !== -1) return exact;
  if (at.startsWith('section:')) {
    const id = at.slice('section:'.length);
    const first = steps.findIndex((s) => (s.kind === 'section' || s.kind === 'question') && s.section.id === id);
    if (first !== -1) return first;
  }
  return 0;
}

export function questionCount(steps: readonly Step[]): number {
  return steps.reduce((n, s) => (s.kind === 'question' ? n + 1 : n), 0);
}
