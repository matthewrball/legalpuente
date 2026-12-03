import { respondentSections, tr, type Section } from '@legalpuente/schema';
import { useLayoutEffect, useRef, type ReactNode } from 'react';
import { instrumentFor } from '../../draft';
import { useApp, useStrings } from '../../store';
import { Icon } from '@legalpuente/ui/Icon';

const S = {
  es: {
    done: 'Secciones completadas',
    remaining: 'Quedan por responder',
    sections: (n: number) => (n === 1 ? '1 sección' : `${n} secciones`),
    of: (a: number, b: number) => `${a} de ${b}`,
    declined: (n: number) => `NS/NR ${n}`,
    declinedLabel: (n: number) => `${n} sin respuesta por decisión suya`,
    skipped: 'Saltada',
    goTo: (id: string, title: string) => `Ir a la sección ${id}: ${title}`,
  },
  en: {
    done: 'Completed sections',
    remaining: 'Still to answer',
    sections: (n: number) => (n === 1 ? '1 section' : `${n} sections`),
    of: (a: number, b: number) => `${a} of ${b}`,
    declined: (n: number) => `DK/NA ${n}`,
    declinedLabel: (n: number) => `${n} you chose not to answer`,
    skipped: 'Skipped',
    goTo: (id: string, title: string) => `Go to section ${id}: ${title}`,
  },
};

interface SectionTally {
  section: Section;
  total: number;
  answered: number;
  declined: number;
  skipped: boolean;
}

/**
 * The coupon book: completed sections hang above as torn stubs, the current section is the coupon in the
 * middle (children), and the sections still in the wallet sit below as perforated tabs.
 */
export function Wallet({ current, children }: { current: string; children: ReactNode }) {
  const { locale, draft, steps, goTo } = useApp();
  const s = useStrings(S);
  const stubsRef = useRef<HTMLOListElement>(null);
  // Keep the most recent stub in view; earlier ones scroll off to the left.
  useLayoutEffect(() => {
    const el = stubsRef.current;
    if (el) el.scrollLeft = el.scrollWidth;
  }, [current]);
  if (!draft) return null;

  const tallies: SectionTally[] = respondentSections(instrumentFor(draft)).map((section) => {
    const questions = steps.filter((st) => st.kind === 'question' && st.section.id === section.id);
    let answered = 0;
    let declined = 0;
    for (const st of questions) {
      if (st.kind !== 'question') continue;
      const a = draft.answers[st.question.id];
      if (a?.kind === 'declined') declined += 1;
      else if (a) answered += 1;
    }
    return { section, total: questions.length, answered, declined, skipped: draft.declinedSections.includes(section.id) };
  });
  const index = tallies.findIndex((t) => t.section.id === current);
  const before = tallies.slice(0, index);
  const after = tallies.slice(index + 1);

  return (
    <div className="wallet">
      {before.length > 0 ? (
        <nav aria-label={s.done}>
          <ol className="stubs" role="list" ref={stubsRef}>
            {before.map((t) => {
              const title = tr(t.section.title, locale);
              return (
                <li key={t.section.id}>
                  <button type="button" className="stub" onClick={() => goTo(`section:${t.section.id}`)} aria-label={s.goTo(t.section.id, title)}>
                    <span className="stub-head">
                      <b className="carbon">{t.section.id}</b>
                      <span className="stub-title">{title}</span>
                    </span>
                    <span className="stub-meta num">
                      {t.skipped ? (
                        <span className="stamp">{s.skipped}</span>
                      ) : (
                        <>
                          <Icon name="check" small />
                          {s.of(t.answered, t.total)}
                        </>
                      )}
                      {t.declined > 0 ? (
                        <span className="stamp" title={s.declinedLabel(t.declined)}>
                          {s.declined(t.declined)}
                        </span>
                      ) : null}
                    </span>
                  </button>
                </li>
              );
            })}
          </ol>
        </nav>
      ) : null}

      <div className="current">
        {children}
        <div className="stack-edge" aria-hidden="true">
          {after.length > 0 ? <span /> : null}
          {after.length > 1 ? <span /> : null}
        </div>
      </div>

      {after.length > 0 ? (
        <nav className="remain" aria-label={s.remaining}>
          <p className="remain-label">
            <span>{s.remaining}</span>
            <span className="num">{s.sections(after.length)}</span>
          </p>
          <ol className="tabs" role="list">
            {after.map((t) => {
              const title = tr(t.section.title, locale);
              return (
                <li key={t.section.id}>
                  <button type="button" className="tab" onClick={() => goTo(`section:${t.section.id}`)} aria-label={s.goTo(t.section.id, title)}>
                    {t.section.id}
                  </button>
                </li>
              );
            })}
          </ol>
        </nav>
      ) : null}
    </div>
  );
}
