/**
 * "Antecedentes de la biblioteca" in the draft case file: passages from the public library found with queries
 * built from the case (see `libraryQueries`: no identity sheet, narratives or sensitive questions, but places and
 * institutions as typed), numbered [B1], [B2]… so the drafting model and the printed
 * file cite them the same way. When the library is not running this is a short note, never an error wall.
 */
import type { BrainPassage } from '@legalpuente/schema';
import { Icon } from '@legalpuente/ui/Icon';
import { useEffect, useMemo, useState } from 'react';
import { useStrings } from '../store';
import { asBrainError, brainSearch, type BrainError } from './brainClient';
import { useBrain } from './brainContext';
import './library.css';
import { PassageMeta, PassageText, SourceActions } from './Passage';
import { mergePassages, queryTerms } from './passages';

/** Passages per case query, and how many the merged list keeps. */
const PER_QUERY = 6;
const MAX_SOURCES = 10;

export type CaseLibraryState =
  | { state: 'checking' }
  | { state: 'ready'; passages: BrainPassage[] }
  | { state: 'unavailable'; error: BrainError };

/** Anchor of source [B<n>] in the draft, for links from the drafting model's answer. */
export const libraryAnchor = (n: number) => `draft-library-B${n}`;

interface Found {
  key: string;
  attempt: number;
  passages?: BrainPassage[];
  error?: BrainError;
}

/** Runs the case queries against the library once it is reachable; merged, de-duplicated, capped. */
export function useCaseLibrary(queries: readonly string[]): { library: CaseLibraryState; retry(): void } {
  const { status, endpoint, connect } = useBrain();
  const key = `${endpoint}\n${queries.join('\n')}`;
  const [attempt, setAttempt] = useState(0);
  const [found, setFound] = useState<Found | null>(null);

  useEffect(() => {
    if (status.state !== 'ready') return;
    const abort = new AbortController();
    const [base, ...list] = key.split('\n');
    Promise.all(list.map((query) => brainSearch(base!, { query, k: PER_QUERY }, abort.signal))).then(
      (lists) => setFound({ key, attempt, passages: mergePassages(lists, MAX_SOURCES) }),
      (error: unknown) => {
        if (!abort.signal.aborted) setFound({ key, attempt, error: asBrainError(error) });
      },
    );
    return () => abort.abort();
  }, [status.state, key, attempt]);

  let library: CaseLibraryState = { state: 'checking' };
  if (status.state === 'error') library = { state: 'unavailable', error: status.error };
  else if (status.state === 'ready' && found?.key === key && found.attempt === attempt) {
    library = found.error ? { state: 'unavailable', error: found.error } : { state: 'ready', passages: found.passages ?? [] };
  }
  const retry = () => (status.state === 'error' ? connect() : setAttempt((n) => n + 1));
  return { library, retry };
}

const S = {
  es: {
    checking: 'Buscando antecedentes en la biblioteca…',
    unreachable:
      'La biblioteca documental no está en marcha en esta computadora. Para ver aquí informes y precedentes relacionados con el caso, iníciela desde la carpeta del repositorio con pnpm brain.',
    noIndex: 'La biblioteca está en marcha pero todavía no tiene índice: constrúyalo con pnpm --filter @legalpuente/brain run index.',
    other: 'La biblioteca no respondió como se esperaba. Revise su dirección en la vista Biblioteca.',
    retry: 'Reintentar',
    empty: 'La biblioteca no encontró pasajes relacionados con este caso.',
    intro:
      'Pasajes de documentos públicos encontrados con búsquedas armadas a partir del caso. Las búsquedas no usan la hoja de identidad, los relatos ni las preguntas sensibles, pero copian los lugares e instituciones tal como se escribieron, y eso puede identificar a alguien; solo van a la biblioteca de esta computadora. Son un punto de partida: verifique cada uno en la fuente.',
    queries: 'Búsquedas',
    quote: (q: string) => `«${q}»`,
  },
  en: {
    checking: 'Looking for library sources…',
    unreachable:
      'The documentary library is not running on this computer. To see related reports and precedents here, start it from the repository folder with pnpm brain.',
    noIndex: 'The library is running but has no index yet: build it with pnpm --filter @legalpuente/brain run index.',
    other: 'The library did not answer as expected. Check its address in the Library view.',
    retry: 'Try again',
    empty: 'The library found no passages related to this case.',
    intro:
      'Passages from public documents found with searches built from the case. The searches leave out the identity sheet, narratives and sensitive questions, but copy places and institutions as typed, which can identify someone; they go only to the library on this computer. They are a starting point: check each one against the source.',
    queries: 'Searches',
    quote: (q: string) => `“${q}”`,
  },
};

export function CaseLibrary({ library, queries, onRetry }: { library: CaseLibraryState; queries: readonly string[]; onRetry(): void }) {
  const s = useStrings(S);
  const terms = useMemo(() => queryTerms(queries.join(' ')), [queries]);

  if (library.state === 'checking') {
    return (
      <p className="draft-empty" role="status">
        {s.checking}
      </p>
    );
  }
  if (library.state === 'unavailable') {
    const { code } = library.error;
    return (
      <div className="lib-note" role="status">
        <p>{code === 'unreachable' ? s.unreachable : code === 'no_index' ? s.noIndex : s.other}</p>
        <button type="button" className="btn btn-quiet lib-action draft-no-print" onClick={onRetry}>
          <Icon name="refresh" small />
          {s.retry}
        </button>
      </div>
    );
  }
  if (!library.passages.length) return <p className="draft-empty">{s.empty}</p>;

  return (
    <>
      <p className="draft-small">{s.intro}</p>
      <p className="draft-small draft-no-print lib-queries">
        {s.queries}: {queries.map((q) => s.quote(q)).join(' · ')}
      </p>
      <ol className="lib-sources">
        {library.passages.map((p, i) => (
          <li key={p.chunkId} id={libraryAnchor(i + 1)} className="lib-hit lib-source" tabIndex={-1}>
            <span className="num carbon lib-hit-n">B{i + 1}</span>
            <div className="lib-hit-body">
              <p className="lib-hit-title">{p.title}</p>
              <PassageMeta passage={p} />
              <PassageText text={p.text} terms={terms} max={420} />
              <SourceActions passage={p} />
            </div>
          </li>
        ))}
      </ol>
    </>
  );
}
