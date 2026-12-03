import { tr } from '@legalpuente/schema';
import { Icon } from '@legalpuente/ui/Icon';
import { useId, useMemo, useState } from 'react';
import type { OpenedCase } from '../model';
import { similarCases } from '../similarity';
import { useAdmin, useStrings } from '../store';
import { withGroup } from './format';
import { S, STATUS_LABEL } from './strings';

export function RelatedPanel({ item, onSelect }: { item: OpenedCase; onSelect(code: string): void }) {
  const { cases } = useAdmin();
  const s = useStrings(S);
  const related = useMemo(() => similarCases(item, cases, 5), [item, cases]);
  return (
    <section className="case-block" aria-labelledby="case-related" id="case-sec-related">
      <h2 id="case-related" className="case-h2">
        {s.related}
      </h2>
      {related.length === 0 ? (
        <p className="case-muted">{s.noRelated}</p>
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
  const pct = Math.round(Math.max(0, Math.min(1, score)) * 100);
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
            className="btn btn-quiet case-rel-group"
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
          <button type="submit" className="btn btn-line" disabled={busy || !name.trim()}>
            {busy ? s.saving : s.groupGo}
          </button>
          <button type="button" className="btn btn-quiet" onClick={() => setGrouping(false)} disabled={busy}>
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
