import { tr, type Answer, type Localized, type TableColumn } from '@legalpuente/schema';
import { useEffect, useRef, useState } from 'react';
import { useApp, useStrings } from '../store';
import { today } from './today';
import { Icon } from '@legalpuente/ui/Icon';

const MAX_ROWS = 200;

const S = {
  es: {
    add: (noun: string) => `Agregar ${noun}`,
    remove: (noun: string, n: number) => `Quitar ${noun} ${n}`,
    pick: 'Elegir',
  },
  en: {
    add: (noun: string) => `Add ${noun}`,
    remove: (noun: string, n: number) => `Remove ${noun} ${n}`,
    pick: 'Choose',
  },
};

interface Row {
  key: number;
  cells: Record<string, string>;
}

let nextKey = 1;
const blankRow = (): Row => ({ key: nextKey++, cells: {} });

/** Repeating rows (victims, alleged perpetrators, properties): one compact stub per row. */
export function TableInput({
  id,
  labelledBy,
  columns,
  rowNoun,
  value,
  onChange,
}: {
  id: string;
  labelledBy: string;
  columns: readonly TableColumn[];
  rowNoun: Localized;
  value: Answer | undefined;
  onChange: (answer: Answer | undefined) => void;
}) {
  const { locale } = useApp();
  const s = useStrings(S);
  const noun = tr(rowNoun, locale);
  const Noun = noun.charAt(0).toLocaleUpperCase(locale) + noun.slice(1);

  // Local rows, so a freshly added blank row stays on screen even though it is not an answer yet.
  const [rows, setRows] = useState<Row[]>(() =>
    value?.kind === 'table' && value.rows.length > 0
      ? value.rows.map((cells) => ({ key: nextKey++, cells }))
      : [blankRow()],
  );
  const [seen, setSeen] = useState(value);
  if (value !== seen) {
    setSeen(value);
    if (value?.kind === 'declined') setRows([blankRow()]);
  }

  const emit = (next: Row[]) => {
    setRows(next);
    const filled = next
      .map((row) => Object.fromEntries(Object.entries(row.cells).filter(([, text]) => text.trim())))
      .filter((cells) => Object.keys(cells).length > 0);
    onChange(filled.length > 0 ? { kind: 'table', rows: filled } : undefined);
  };

  // After adding a row, move focus to its first field; after removing one, to the add button.
  const listRef = useRef<HTMLOListElement>(null);
  const addRef = useRef<HTMLButtonElement>(null);
  const [focusRow, setFocusRow] = useState<number | null>(null);
  useEffect(() => {
    if (focusRow === null) return;
    listRef.current?.querySelector<HTMLElement>(`[data-row="${focusRow}"] .field`)?.focus();
    setFocusRow(null);
  }, [focusRow]);

  return (
    <div className="qi-table" role="group" aria-labelledby={labelledBy}>
      {rows.length > 0 ? (
        <ol className="qi-rows" ref={listRef}>
          {rows.map((row, index) => {
            const n = index + 1;
            const headId = `${id}-row-${row.key}`;
            return (
              <li key={row.key} className="qi-row" data-row={row.key}>
                <fieldset className="qi-fieldset" aria-labelledby={headId}>
                  <div className="qi-row-head">
                    <span className="caps carbon num" id={headId}>
                      {Noun} {n}
                    </span>
                    <button
                      type="button"
                      className="qi-icon-btn"
                      aria-label={s.remove(noun, n)}
                      onClick={() => {
                        emit(rows.filter((r) => r.key !== row.key));
                        addRef.current?.focus();
                      }}
                    >
                      <Icon name="trash" />
                    </button>
                  </div>
                  {columns.map((column) => {
                    const fieldId = `${id}-${row.key}-${column.id}`;
                    const cell = row.cells[column.id] ?? '';
                    const set = (text: string) =>
                      emit(rows.map((r) => (r.key === row.key ? { ...r, cells: { ...r.cells, [column.id]: text } } : r)));
                    return (
                      <div key={column.id} className="qi-cell">
                        <label className="label" htmlFor={fieldId}>
                          {tr(column.label, locale)}
                        </label>
                        {column.input === 'choice' ? (
                          <select
                            id={fieldId}
                            className="field qi-select"
                            value={cell}
                            onChange={(e) => set(e.target.value)}
                          >
                            <option value="">{s.pick}</option>
                            {(column.choices ?? []).map((choice) => (
                              <option key={choice.value} value={choice.value}>
                                {tr(choice.label, locale)}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <input
                            id={fieldId}
                            className={column.input === 'date' ? 'field num' : 'field'}
                            type={column.input === 'date' ? 'date' : 'text'}
                            max={column.input === 'date' ? today() : undefined}
                            maxLength={column.input === 'text' ? 5_000 : undefined}
                            autoComplete="off"
                            value={cell}
                            onChange={(e) => set(e.target.value)}
                          />
                        )}
                      </div>
                    );
                  })}
                </fieldset>
              </li>
            );
          })}
        </ol>
      ) : null}
      <button
        ref={addRef}
        type="button"
        className="btn btn-line qi-add"
        disabled={rows.length >= MAX_ROWS}
        onClick={() => {
          const row = blankRow();
          emit([...rows, row]);
          setFocusRow(row.key);
        }}
      >
        <Icon name="plus" />
        {s.add(noun)}
      </button>
    </div>
  );
}
