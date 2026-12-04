import { tr } from '@legalpuente/schema';
import { Icon } from '@legalpuente/ui/Icon';
import { useId, useState } from 'react';
import type { OpenedCase } from '../model';
import type { SimilarCase } from '../similarity';
import { useAdmin, useStrings } from '../store';
import { withGroup } from './format';
import { S, STATUS_LABEL } from './strings';

const percent = (score: number) => Math.round(Math.max(0, Math.min(1, score)) * 100);

export function RelatedPanel({ item, related, onSelect }: { item: OpenedCase; related: readonly SimilarCase[]; onSelect(code: string): void }) {
  const s = useStrings(S);
  return (
    <section className="case-panel" aria-labelledby="case-related">
      <h2 id="case-related" className="case-h2">
        {s.related} <span className="num case-h2-count">{related.length}</span>
      </h2>
      {related.length === 0 ? (
        <p className="case-empty-note">
          <Icon name="link" small />
          {s.noRelated}
        </p>
      ) : (
        <ol className="case-related">
          {related.map((r) => (
            <RelatedRow key={r.item.code} item={item} other={r.item} score={r.score} reasons={r.reasons} onSelect={onSelect} />
          ))}
        </ol>
      )}
    </section>
  );
}

const SUMMARY = 3;

/** The closest few related cases, for the stub rail. */
export function RelatedSummary({ related, onSelect, onShowAll }: { related: readonly SimilarCase[]; onSelect(code: string): void; onShowAll(): void }) {
  const { locale } = useAdmin();
  const s = useStrings(S);
  if (related.length === 0) return <p className="rail-muted">{s.noRelated}</p>;
  return (
    <>
      <ul className="rail-links">
        {related.slice(0, SUMMARY).map((r) => (
          <li key={r.item.code}>
            <button type="button" className="rail-case" onClick={() => onSelect(r.item.code)}>
              <span className="rail-case-code num">{r.item.code}</span>
              <span className="rail-case-label">{tr(r.item.category?.label ?? r.item.instrument.title, locale)}</span>
              <span className="rail-case-score num" title={s.similarity}>
                {percent(r.score)}%
              </span>
            </button>
          </li>
        ))}
      </ul>
      <button type="button" className="case-link" onClick={onShowAll}>
        {s.seeAll} <span className="num">({related.length})</span>
      </button>
    </>
  );
}

function RelatedRow({
  item,
  other,
  score,
  reasons,
  onSelect,
}: {
  item: OpenedCase;
  other: OpenedCase;
  score: number;
  reasons: { kind: string; label: { es: string; en: string } }[];
  onSelect(code: string): void;
}) {
  const { locale, saveWork } = useAdmin();
  const s = useStrings(S);
  const [grouping, setGrouping] = useState(false);
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const [done, setDone] = useState<string | null>(null);
  const inputId = useId();
  const listId = useId();
  const pct = percent(score);
  const suggestions = [...other.work.groups.filter((g) => !item.work.groups.includes(g)), ...item.work.groups.filter((g) => !other.work.groups.includes(g))];
  const shared = item.work.groups.filter((g) => other.work.groups.includes(g));

  const group = async () => {
    const g = name.trim();
    if (!g) return;
    setBusy(true);
    setError(false);
    try {
      if (!other.work.groups.includes(g)) await saveWork(other.code, withGroup(other.work, g));
      if (!item.work.groups.includes(g)) await saveWork(item.code, withGroup(item.work, g));
      setDone(g);
      setGrouping(false);
      setName('');
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  };

  return (
    <li className="case-rel">
      <button type="button" className="case-rel-open" onClick={() => onSelect(other.code)}>
        <span className="case-rel-code num carbon">{other.code}</span>
        <span className="case-rel-cat">{other.category ? tr(other.category.label, locale) : tr(other.instrument.title, locale)}</span>
        <span className="case-rel-status ink-2">{STATUS_LABEL[locale][other.record.status]}</span>
        <span className="case-rel-score" aria-label={`${s.similarity} ${pct}%`}>
          <span className="case-bar" aria-hidden="true">
            <span style={{ width: `${pct}%` }} />
          </span>
          <span className="num" aria-hidden="true">
            {pct}%
          </span>
        </span>
        <Icon name="chevron" small />
      </button>
      <div className="case-rel-foot">
        <ul className="case-chips">
          {reasons.map((r, i) => (
            <li key={`${r.kind}-${i}`} className="case-reason">
              {tr(r.label, locale)}
            </li>
          ))}
          {shared.map((g) => (
            <li key={g} className="chip">
              {g}
            </li>
          ))}
        </ul>
        {!grouping ? (
          <button
            type="button"
            className="btn btn-quiet case-btn-sm case-rel-group"
            onClick={() => {
              setGrouping(true);
              setName(suggestions[0] ?? '');
            }}
          >
            <Icon name="link" small />
            {s.group}
          </button>
        ) : null}
      </div>
      {done ? (
        <p className="case-ok" role="status">
          <Icon name="check" small />
          {s.grouped(done)}
        </p>
      ) : null}
      {grouping ? (
        <form
          className="case-group-add"
          aria-label={s.groupTitle(other.code)}
          onSubmit={(e) => {
            e.preventDefault();
            void group();
          }}
        >
          <label htmlFor={inputId} className="sr-only">
            {s.groupName}
          </label>
          <input
            id={inputId}
            className="field case-group-input"
            list={listId}
            maxLength={120}
            placeholder={s.groupName}
            value={name}
            onChange={(e) => setName(e.target.value)}
            autoFocus
          />
          <datalist id={listId}>
            {suggestions.map((g) => (
              <option key={g} value={g} />
            ))}
          </datalist>
          <button type="submit" className="btn btn-line case-btn-sm" disabled={busy || !name.trim()}>
            {busy ? s.saving : s.groupGo}
          </button>
          <button type="button" className="btn btn-quiet case-btn-sm" onClick={() => setGrouping(false)} disabled={busy}>
            {s.cancel}
          </button>
        </form>
      ) : null}
      {error ? (
        <p className="case-error" role="alert">
          {s.error}
        </p>
      ) : null}
    </li>
  );
}
