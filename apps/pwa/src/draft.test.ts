import { INSTRUMENTS, respondentSections } from '@legalpuente/schema';
import { describe, expect, it } from 'vitest';
import { instrumentFor, newDraft, stepIndexOf, stepKey, stepsFor } from './draft';

describe('stepsFor', () => {
  it('gives every non-sensitive section its first question as first screen, with no empty section screen', () => {
    const draft = newDraft('unsure', 'es');
    const steps = stepsFor(draft);
    for (const step of steps) if (step.kind === 'section') expect(step.section.sensitive, step.section.id).toBe(true);
    const sectionA = respondentSections(instrumentFor(draft))[0]!;
    const first = steps[stepIndexOf(steps, `section:${sectionA.id}`)]!;
    expect(first.kind).toBe('question');
    expect(first.kind === 'question' && first.firstInSection).toBe(true);
  });

  it('keeps a permission screen in front of sensitive sections', () => {
    const draft = newDraft('detention_torture', 'es');
    const sensitive = INSTRUMENTS.detention.sections.find((s) => s.sensitive)!;
    const steps = stepsFor(draft);
    expect(stepKey(steps[stepIndexOf(steps, `section:${sensitive.id}`)]!)).toBe(`section:${sensitive.id}`);
  });

  it('jumps past a declined sensitive section to the next section', () => {
    const draft = newDraft('detention_torture', 'es');
    const sections = respondentSections(INSTRUMENTS.detention);
    const i = sections.findIndex((s) => s.sensitive);
    const declined = { ...draft, declinedSections: [sections[i]!.id] };
    const steps = stepsFor(declined);
    const gate = stepIndexOf(steps, `section:${sections[i]!.id}`);
    const after = steps[gate + 1]!;
    expect(after.kind === 'question' || after.kind === 'section' ? after.section.id : after.kind).toBe(sections[i + 1]!.id);
  });
});
