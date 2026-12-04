import type { BrainPassage } from '@legalpuente/schema';
import { Icon } from '@legalpuente/ui/Icon';
import { useMemo, useState } from 'react';
import { useCopy } from '../draft/useCopy';
import { useStrings } from '../store';
import './library.css';
import { excerptWindow, formatCitation, highlightRanges, passageYear, sourceHref, textParts } from './passages';

const S = {
  es: {
    open: 'Abrir fuente',
    openLabel: (title: string, page: number | null) =>
      `Abrir fuente: ${title}${page !== null ? `, página ${page}` : ''} (se abre en otra pestaña)`,
    copy: 'Copiar cita',
    copied: 'Cita copiada',
    copyFailed: 'No se pudo copiar',
    page: (n: number) => `p. ${n}`,
    noPage: 'Documento Word: sin página',
    languages: { ES: 'Español', EN: 'Inglés' },
    more: 'Mostrar el pasaje completo',
    less: 'Mostrar menos',
  },
  en: {
    open: 'Open source',
    openLabel: (title: string, page: number | null) =>
      `Open source: ${title}${page !== null ? `, page ${page}` : ''} (opens in a new tab)`,
    copy: 'Copy citation',
    copied: 'Citation copied',
    copyFailed: 'Could not copy',
    page: (n: number) => `p. ${n}`,
    noPage: 'Word document: no page',
    languages: { ES: 'Spanish', EN: 'English' },
    more: 'Show the whole passage',
    less: 'Show less',
  },
};

/** Organization · type · symbol · year · page · language, on one wrapping line. */
export function PassageMeta({ passage: p }: { passage: BrainPassage }) {
  const s = useStrings(S);
  const year = passageYear(p);
  return (
    <p className="lib-meta">
      <span className="lib-meta-org">{p.organization}</span>
      {p.documentType ? <span>{p.documentType}</span> : null}
      {p.docSymbol ? <span className="num carbon lib-symbol">{p.docSymbol}</span> : null}
      {year !== null ? <span className="num">{year}</span> : null}
      <span className="num">{p.page !== null ? s.page(p.page) : s.noPage}</span>
      <span lang={p.language.toLowerCase()} className="lib-lang">
        {s.languages[p.language]}
      </span>
    </p>
  );
}

/**
 * Passage text with the query terms marked, as React text nodes (never HTML). Long passages show a window
 * around the first match, with a toggle for the whole text.
 */
export function PassageText({ text, terms, max = 640 }: { text: string; terms: readonly string[]; max?: number }) {
  const s = useStrings(S);
  const [whole, setWhole] = useState(false);
  const ranges = useMemo(() => highlightRanges(text, terms), [text, terms]);
  const view = whole ? { start: 0, end: text.length } : excerptWindow(text, ranges, max);
  const cut = view.start > 0 || view.end < text.length;
  return (
    <>
      <p className="lib-text">
        {view.start > 0 ? '… ' : null}
        {textParts(text, ranges, view.start, view.end).map((part, i) =>
          part.hit ? <mark key={i}>{part.text}</mark> : <span key={i}>{part.text}</span>,
        )}
        {view.end < text.length ? ' …' : null}
      </p>
      {cut || whole ? (
        <button type="button" className="lib-more draft-no-print" aria-expanded={whole} onClick={() => setWhole(!whole)}>
          {whole ? s.less : s.more}
        </button>
      ) : null}
    </>
  );
}

/** "Abrir fuente" (on the page when known) and "Copiar cita". */
export function SourceActions({ passage }: { passage: BrainPassage }) {
  const s = useStrings(S);
  const [state, copy] = useCopy();
  const href = sourceHref(passage);
  return (
    <div className="lib-actions draft-no-print">
      {href ? (
        <a
          className="btn btn-quiet lib-action"
          href={href}
          target="_blank"
          rel="noreferrer noopener"
          aria-label={s.openLabel(passage.title, passage.page)}
        >
          <Icon name="link" small />
          {s.open}
        </a>
      ) : null}
      <button
        type="button"
        className="btn btn-quiet lib-action"
        onClick={() => copy(formatCitation(passage, 'text'), formatCitation(passage, 'html'))}
      >
        <Icon name={state === 'copied' ? 'check' : 'copy'} small />
        {state === 'copied' ? s.copied : state === 'failed' ? s.copyFailed : s.copy}
      </button>
    </div>
  );
}

/** Scrolls to a passage, moves focus to it and flashes it briefly (no motion under reduced motion). */
export function revealPassage(id: string): void {
  const el = document.getElementById(id);
  if (!el) return;
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  el.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'center' });
  el.focus({ preventScroll: true });
  el.dataset.flash = 'true';
  window.setTimeout(() => delete el.dataset.flash, 1600);
}
