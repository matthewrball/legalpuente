import type { BrainPassage } from '@legalpuente/schema';
import { Icon } from '@legalpuente/ui/Icon';
import { useEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from 'react';
import { CaseLibrary, useCaseLibrary } from '../library/CaseLibrary';
import type { OpenedCase } from '../model';
import { useAdmin, useStrings } from '../store';
import { AssistPanel } from './AssistPanel';
import {
  buildCaseFile,
  CASE_FILE_STRINGS,
  caseFileToMarkdown,
  declinedLabel,
  libraryQueries,
  PART_ORDER,
  type AccountEntry,
  type ChronologyEntry,
  type MechanismRow,
  type PartId,
  type RefValue,
} from './caseFile';
import './draft.css';
import { useCopy } from './useCopy';

const NO_SOURCES: readonly BrainPassage[] = [];

const S = {
  es: {
    back: 'Volver al caso',
    print: 'Imprimir / Guardar PDF',
    copy: 'Copiar como texto',
    copied: 'Copiado',
    copyFailed: 'No se pudo copiar. Seleccione el texto a mano.',
    toolbar: 'Acciones del borrador',
    contents: 'Partes del expediente',
    approximate: 'Fechas aproximadas',
    exactDates: 'Fechas exactas',
    copyMessage: 'Copiar mensaje',
    messageNote:
      'Solo la redacción de las preguntas, sin datos que identifiquen a la persona. No incluye lo que prefirió no responder ni las preguntas sensibles.',
    tableLabel: (ref: string) => `Tabla ${ref}`,
    legalLegend: 'Cada fila es una sección del instrumento con preguntas jurídicas [J].',
  },
  en: {
    back: 'Back to the case',
    print: 'Print / Save PDF',
    copy: 'Copy as text',
    copied: 'Copied',
    copyFailed: 'Could not copy. Select the text by hand.',
    toolbar: 'Draft actions',
    contents: 'Parts of the case file',
    approximate: 'Approximate dates',
    exactDates: 'Exact dates',
    copyMessage: 'Copy message',
    messageNote:
      'Question wording only, with no identifying details. Leaves out what the person preferred not to answer and sensitive questions.',
    tableLabel: (ref: string) => `Table ${ref}`,
    legalLegend: 'Each row is a section of the instrument with legal [J] questions.',
  },
};

const partAnchor = (id: PartId) => `draft-${id}`;

/**
 * The draft case file as a document workspace on the desk: a slim toolbar, the parts outline on the left
 * (following the reading position), the document on a white sheet, and the local-model stub on the right.
 */
export function DraftView({ item, onBack }: { item: OpenedCase; onBack(): void }) {
  const { locale } = useAdmin();
  const s = useStrings(S);
  const doc = CASE_FILE_STRINGS[locale];
  const file = useMemo(() => buildCaseFile(item, locale), [item, locale]);
  const queries = useMemo(() => libraryQueries(item, locale), [item, locale]);
  const { library, retry: retryLibrary } = useCaseLibrary(queries);
  const sources = library.state === 'ready' ? library.passages : NO_SOURCES;
  // The model gets the case file without the library part (it receives the sources as [B#] instead);
  // copying and printing include it once loaded.
  const markdown = useMemo(() => caseFileToMarkdown(file, locale), [file, locale]);
  const fullMarkdown = useMemo(() => caseFileToMarkdown(file, locale, sources), [file, locale, sources]);
  const [copyState, copy] = useCopy();
  const pageRef = useRef<HTMLDivElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const current = useCurrentPart(pageRef);

  useEffect(() => {
    pageRef.current?.scrollTo(0, 0);
    headingRef.current?.focus();
  }, [item.code]);

  const counts: Partial<Record<PartId, number>> = {
    consent: file.consent.rows.filter((r) => r.granted).length,
    chronology: file.chronology.length,
    account: file.account.reduce((n, section) => n + section.entries.length, 0),
    people: file.people.tables.length + file.people.choices.length,
    evidence: file.evidence.files.length,
    gaps: file.gaps.length,
    standards: file.standards.length,
    mechanisms: file.mechanisms.rows.filter((m) => m.allowed === 'allowed').length,
    health: file.health.length,
    library: library.state === 'ready' ? sources.length : undefined,
  };

  const jump = (id: PartId) => {
    const target = document.getElementById(partAnchor(id));
    if (!target) return;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    target.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
    target.querySelector<HTMLElement>('h2')?.focus({ preventScroll: true });
  };

  return (
    <div className="ws-page draft" ref={pageRef}>
      <div className="draft-bar" role="toolbar" aria-label={s.toolbar}>
        <button type="button" className="btn btn-quiet draft-bar-btn" onClick={onBack}>
          <Icon name="back" small />
          <span className="draft-bar-label">{s.back}</span>
        </button>
        <p className="draft-bar-title">
          <span className="caps num carbon draft-bar-code">{file.code}</span>
          <span className="draft-bar-name">{doc.title}</span>
        </p>
        <span className="draft-copy-status" role="status">
          {copyState === 'copied' ? s.copied : copyState === 'failed' ? s.copyFailed : ''}
        </span>
        <button type="button" className="btn btn-quiet draft-bar-btn" onClick={() => copy(fullMarkdown)}>
          <Icon name={copyState === 'copied' ? 'check' : 'copy'} small />
          <span className="draft-bar-label">{s.copy}</span>
        </button>
        <button type="button" className="btn draft-bar-btn draft-ink" onClick={() => window.print()}>
          <Icon name="print" small />
          <span className="draft-bar-label">{s.print}</span>
        </button>
      </div>

      <div className="draft-layout">
        <nav className="draft-outline" aria-label={s.contents}>
          <h2 className="caps draft-outline-title">{s.contents}</h2>
          <ol>
            {PART_ORDER.map((id, i) => (
              <li key={id}>
                <a
                  href={`#${partAnchor(id)}`}
                  aria-current={current === id ? 'location' : undefined}
                  onClick={(e) => {
                    e.preventDefault();
                    jump(id);
                  }}
                >
                  <span className="num draft-outline-n">{i + 1}</span>
                  <span className="draft-outline-label">{doc.parts[id]}</span>
                  {counts[id] !== undefined ? <span className="num draft-outline-count">{counts[id]}</span> : null}
                </a>
              </li>
            ))}
          </ol>
        </nav>

        <article className="coupon draft-doc" aria-labelledby="draft-title" lang={locale}>
          <header className="draft-head">
            <p className="caps num carbon draft-code">{file.code}</p>
            <h1 id="draft-title" className="draft-title" ref={headingRef} tabIndex={-1}>
              {doc.title}
            </h1>
            <p className="draft-instrument">{file.instrumentTitle}</p>
            <p className="draft-notice">
              <Icon name="alert" small />
              <span>{doc.notice}</span>
            </p>
          </header>
          <div className="perf" aria-hidden="true" />

          <Part id="facts" title={doc.parts.facts}>
            <dl className="draft-facts">
              {file.facts.map((f) => (
                <div key={f.label} className="draft-fact">
                  <dt>{f.label}</dt>
                  <dd className={f.urgent ? 'draft-urgent' : undefined}>
                    {f.urgent ? <Icon name="alert" small /> : null}
                    {f.value}
                  </dd>
                </div>
              ))}
            </dl>
          </Part>

          <Part id="consent" title={doc.parts.consent}>
            <ul className="draft-consent">
              {file.consent.rows.map((r) => (
                <li key={r.id} data-granted={r.granted}>
                  <span>{r.label}</span>
                  <Verdict granted={r.granted} yes={doc.granted} no={doc.denied} />
                </li>
              ))}
            </ul>
            {file.consent.related.length ? (
              <>
                <h3 className="draft-h3">{doc.relatedConsent}</h3>
                <RefList items={file.consent.related} />
              </>
            ) : null}
          </Part>

          <Part id="chronology" title={doc.parts.chronology}>
            {file.chronology.length ? (
              <Chronology entries={file.chronology} exactTitle={s.exactDates} approxTitle={s.approximate} />
            ) : (
              <p className="draft-empty">{doc.noChronology}</p>
            )}
          </Part>

          <Part id="account" title={doc.parts.account}>
            {file.account.length ? null : <p className="draft-empty">{doc.noAccount}</p>}
            {file.account.map((section) => (
              <section key={section.id} className="draft-account" aria-labelledby={`draft-account-${section.id}`}>
                <h3 className="draft-h3" id={`draft-account-${section.id}`}>
                  <span className="num carbon draft-h3-n">{section.id}</span>
                  {section.title}
                </h3>
                {section.entries.map((e) => (
                  <Entry key={e.ref} entry={e} />
                ))}
              </section>
            ))}
          </Part>

          <Part id="people" title={doc.parts.people}>
            {!file.people.tables.length && !file.people.choices.length ? (
              <p className="draft-empty">{doc.noPeople}</p>
            ) : null}
            {file.people.tables.map((t) => (
              <section key={t.ref} className="draft-subpart" aria-label={s.tableLabel(t.ref)}>
                <h3 className="draft-h3">
                  <Ref value={t.ref} /> {t.prompt}
                </h3>
                <Table label={s.tableLabel(t.ref)} head={t.columns} rows={t.rows} />
              </section>
            ))}
            {file.people.choices.length ? <RefList items={file.people.choices} /> : null}
          </Part>

          <Part id="evidence" title={doc.parts.evidence}>
            <h3 className="draft-h3">{doc.files}</h3>
            {file.evidence.files.length ? (
              <Table
                label={doc.files}
                head={[doc.kind, doc.description, doc.size, doc.hash, doc.stripped, doc.modified]}
                numeric={[2, 3]}
                rows={file.evidence.files.map((f) => [
                  f.kind,
                  [f.description || doc.none, f.pendingTranscript ? doc.pending : '', f.teamTranscript ? doc.teamTranscript : '']
                    .filter(Boolean)
                    .join(' · '),
                  f.size,
                  f.sha256,
                  f.metadataStripped ? doc.strippedYes : doc.strippedNo,
                  f.modifiedAt ?? doc.none,
                ])}
              />
            ) : (
              <p className="draft-empty">{doc.noFiles}</p>
            )}
            {file.evidence.stated.length ? (
              <>
                <h3 className="draft-h3">{doc.stated}</h3>
                <RefList items={file.evidence.stated} />
              </>
            ) : null}
            <h3 className="draft-h3">{doc.legalTitle}</h3>
            <p className="draft-small draft-legend">{s.legalLegend}</p>
            <Table
              label={doc.legalTitle}
              head={[doc.section, doc.answered, doc.declinedCol, doc.missing]}
              numeric={[1, 2, 3]}
              rows={file.evidence.legal.map((r) => [
                `${r.id}. ${r.title}`,
                r.answered.join(', ') || doc.none,
                r.declined.join(', ') || doc.none,
                r.missing.join(', ') || doc.none,
              ])}
            />
          </Part>

          <Part id="gaps" title={doc.parts.gaps}>
            {file.gaps.length ? (
              <>
                <ul className="draft-gaps">
                  {file.gaps.map((g) => (
                    <li key={g.ref}>
                      <Ref value={g.ref} />
                      <span>
                        {g.prompt}
                        {g.sensitive ? <span className="draft-tag">{doc.sensitive}</span> : null}
                      </span>
                      {g.reason ? (
                        <span className="stamp">{declinedLabel(g.reason, locale)}</span>
                      ) : (
                        <span className="draft-small">{doc.missingShort}</span>
                      )}
                    </li>
                  ))}
                </ul>
                <GapMessage message={file.gapMessage} title={doc.gapMessage} empty={doc.gapMessageEmpty} />
              </>
            ) : (
              <p className="draft-empty">{doc.noGaps}</p>
            )}
          </Part>

          <Part id="standards" title={doc.parts.standards}>
            {file.standards.length ? (
              <ul className="draft-standards">
                {file.standards.map((st) => (
                  <li key={`${st.sections.join()}-${st.standard}`}>
                    <p className="draft-standard">{st.standard}</p>
                    <p className="draft-small">
                      {doc.sections} <span className="num carbon">{st.sections.join(', ')}</span>
                    </p>
                    <p>{st.use}</p>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="draft-empty">{doc.noStandards}</p>
            )}
          </Part>

          <Part id="mechanisms" title={doc.parts.mechanisms}>
            <p className="draft-lead">{file.mechanisms.nameDisclosure ? doc.nameYes : doc.nameNo}</p>
            <ul className="draft-mechanisms">
              {file.mechanisms.rows.map((m) => (
                <Mechanism key={m.name} row={m} />
              ))}
            </ul>
          </Part>

          <Part id="health" title={doc.parts.health}>
            {file.health.length ? <RefList items={file.health} /> : <p className="draft-empty">{doc.noHealth}</p>}
          </Part>

          <Part id="library" title={doc.parts.library} noPrint={!sources.length}>
            <CaseLibrary library={library} queries={queries} onRetry={retryLibrary} />
          </Part>
        </article>

        <AssistPanel file={file} markdown={markdown} library={sources} />
      </div>
    </div>
  );
}

/** The part whose heading last scrolled past the toolbar: the outline marks it as the reading position. */
function useCurrentPart(pageRef: RefObject<HTMLDivElement | null>): PartId {
  const [current, setCurrent] = useState<PartId>(PART_ORDER[0]);
  useEffect(() => {
    const page = pageRef.current;
    if (!page) return;
    let frame = 0;
    const measure = () => {
      frame = 0;
      const top = page.getBoundingClientRect().top;
      // A part counts as "being read" once its heading passes the upper 45% of the visible page.
      const line = top + page.clientHeight * 0.45;
      let next: PartId = PART_ORDER[0];
      for (const id of PART_ORDER) {
        const el = document.getElementById(partAnchor(id));
        if (el && el.getBoundingClientRect().top <= line) next = id;
      }
      if (page.scrollTop + page.clientHeight >= page.scrollHeight - 4) next = 'library';
      setCurrent(next);
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(measure);
    };
    measure();
    page.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      page.removeEventListener('scroll', onScroll);
      cancelAnimationFrame(frame);
    };
  }, [pageRef]);
  return current;
}

function Part({ id, title, noPrint = false, children }: { id: PartId; title: string; noPrint?: boolean; children: ReactNode }) {
  return (
    <section className={noPrint ? 'draft-part draft-no-print' : 'draft-part'} id={partAnchor(id)} aria-labelledby={`${partAnchor(id)}-h`}>
      <h2 className="draft-h2" id={`${partAnchor(id)}-h`} tabIndex={-1}>
        <span className="num carbon draft-h2-n">{PART_ORDER.indexOf(id) + 1}</span>
        {title}
      </h2>
      {children}
    </section>
  );
}

function Ref({ value }: { value: string }) {
  return <span className="caps num carbon draft-ref">{value}</span>;
}

function Verdict({ granted, yes, no }: { granted: boolean; yes: string; no: string }) {
  return (
    <span className="draft-verdict" data-granted={granted}>
      <Icon name={granted ? 'check' : 'close'} small />
      {granted ? yes : no}
    </span>
  );
}

/** One answer in the account: narratives as quoted blocks, short answers as question / answer rows. */
function Entry({ entry: e }: { entry: AccountEntry }) {
  const { locale } = useAdmin();
  const doc = CASE_FILE_STRINGS[locale];
  const tags = (
    <>
      {e.dictated ? <span className="draft-tag">{doc.dictated}</span> : null}
      {e.pending ? (
        <span className="draft-tag draft-tag-pending">
          <Icon name="mic" small />
          {doc.pending}
        </span>
      ) : null}
      {e.teamTranscript ? (
        <span className="draft-tag">
          <Icon name="mic" small />
          {doc.teamTranscript}
        </span>
      ) : null}
    </>
  );
  const text = e.text ? e.text : <span className="draft-pending-text">{doc.pendingEmpty}</span>;
  if (e.kind === 'narrative') {
    return (
      <figure className="draft-quote">
        <figcaption>
          <Ref value={e.ref} /> {e.prompt}
          {tags}
        </figcaption>
        <blockquote>{text}</blockquote>
      </figure>
    );
  }
  return (
    <div className="draft-line">
      <p className="draft-line-q">
        <Ref value={e.ref} /> {e.prompt}
      </p>
      <p className="draft-line-a">
        {e.kind === 'declined' ? <span className="stamp">{e.text}</span> : text}
        {tags}
      </p>
    </div>
  );
}

function RefList({ items }: { items: RefValue[] }) {
  return (
    <dl className="draft-reflist">
      {items.map((r) => (
        <div key={r.ref}>
          <dt>
            <Ref value={r.ref} /> {r.prompt}
          </dt>
          <dd>{r.value}</dd>
        </div>
      ))}
    </dl>
  );
}

function Table({ label, head, rows, numeric = [] }: { label: string; head: string[]; rows: string[][]; numeric?: number[] }) {
  return (
    <div className="draft-table-wrap" role="region" aria-label={label} tabIndex={0}>
      <table className="draft-table">
        <thead>
          <tr>
            {head.map((h) => (
              <th key={h} scope="col">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, r) => (
            <tr key={r}>
              {row.map((value, c) => (
                <td key={c} className={numeric.includes(c) ? 'num' : undefined}>
                  {value}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Chronology({ entries, exactTitle, approxTitle }: { entries: ChronologyEntry[]; exactTitle: string; approxTitle: string }) {
  const exact = entries.filter((e) => e.exact);
  const approx = entries.filter((e) => !e.exact);
  const list = (items: ChronologyEntry[], offset: number) => (
    <ol className="draft-timeline" start={offset + 1}>
      {items.map((e, i) => (
        <li key={`${e.ref}-${offset + i}`}>
          <p className={e.exact ? 'draft-when num' : 'draft-when draft-when-approx'}>{e.when}</p>
          <div>
            <p className="draft-event">{e.label}</p>
            {e.detail ? <p className="draft-event-detail">{e.detail}</p> : null}
            <p className="draft-small">
              <Ref value={e.ref} /> {e.section}
            </p>
          </div>
        </li>
      ))}
    </ol>
  );
  if (!exact.length || !approx.length) return list(entries, 0);
  return (
    <>
      <h3 className="draft-h3">{exactTitle}</h3>
      {list(exact, 0)}
      <h3 className="draft-h3">{approxTitle}</h3>
      {list(approx, exact.length)}
    </>
  );
}

function GapMessage({ message, title, empty }: { message: string; title: string; empty: string }) {
  const s = useStrings(S);
  const [state, copy] = useCopy();
  return (
    <div className="draft-message">
      <div className="draft-message-head">
        <h3 className="draft-h3">{title}</h3>
        {message ? (
          <button type="button" className="btn btn-quiet draft-no-print" onClick={() => copy(message)}>
            <Icon name={state === 'copied' ? 'check' : 'copy'} small />
            {state === 'copied' ? s.copied : s.copyMessage}
          </button>
        ) : null}
      </div>
      {message ? <p className="draft-message-text">{message}</p> : <p className="draft-empty">{empty}</p>}
      <p className="draft-small">{state === 'failed' ? s.copyFailed : s.messageNote}</p>
    </div>
  );
}

function Mechanism({ row }: { row: MechanismRow }) {
  const { locale } = useAdmin();
  const doc = CASE_FILE_STRINGS[locale];
  const verdict = row.allowed === 'allowed' ? doc.allowed : row.allowed === 'not_allowed' ? doc.notAllowed : doc.noConsentRow;
  return (
    <li className="draft-mechanism">
      <div className="draft-mechanism-head">
        <p className="draft-mechanism-name">{row.name}</p>
        <span className="draft-route" data-allowed={row.allowed}>
          <Icon name={row.allowed === 'allowed' ? 'check' : row.allowed === 'not_allowed' ? 'close' : 'alert'} small />
          {verdict}
        </span>
      </div>
      {row.consent.length ? (
        <p className="draft-small">
          {row.consent.map((c) => `${c.label}: ${c.granted ? doc.granted : doc.denied}`).join(' · ')}
        </p>
      ) : null}
      <p className="draft-mechanism-does">{row.does}</p>
    </li>
  );
}
