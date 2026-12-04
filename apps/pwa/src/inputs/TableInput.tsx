import { tr, type Answer, type Localized, type TableColumn } from '@legalpuente/schema';
import { Icon } from '@legalpuente/ui/Icon';
import { useEffect, useRef, useState } from 'react';
import { useApp, useStrings } from '../store';
import { Dictate } from './Dictate';
import { DateField, GrowText } from './fields';

const MAX_ROWS = 200;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

const S = {
  es: {
    add: (noun: string) => `Agregar ${noun}`,
    remove: (noun: string, n: number) => `Quitar ${noun} ${n}`,
    pick: 'Elegir una opción',
  },
  en: {
    add: (noun: string) => `Add ${noun}`,
    remove: (noun: string, n: number) => `Remove ${noun} ${n}`,
    pick: 'Choose an option',
  },
};

interface Row {
  key: number;
  cells: Record<string, string>;
}

let nextKey = 1;
const blankRow = (): Row => ({ key: nextKey++, cells: {} });

/**
 * Repeating rows (events, victims, alleged perpetrators, properties): one card per row. Date cells take an exact
 * date (stored as YYYY-MM-DD) or an approximate one in words (stored as written).
 */
export function TableInput({
  id,
  questionRef,
  labelledBy,
  columns,
  rowNoun,
  dictation,
  value,
  onChange,
}: {
  id: string;
  questionRef: string;
  labelledBy: string;
  columns: readonly TableColumn[];
  rowNoun: Localized;
  dictation: boolean;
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
  // Dictation appends to a cell several times between renders; always build on the latest rows.
  const rowsRef = useRef(rows);
  rowsRef.current = rows;

  const emit = (next: Row[]) => {
    rowsRef.current = next;
    setRows(next);
    const filled = next
      .map((row) => Object.fromEntries(Object.entries(row.cells).filter(([, text]) => text.trim())))
      .filter((cells) => Object.keys(cells).length > 0);
    onChange(filled.length > 0 ? { kind: 'table', rows: filled } : undefined);
  };

  // After adding a row, move focus to its heading (never into its date field: on phones that opens the picker);
  // after removing one, to the add button.
  const listRef = useRef<HTMLOListElement>(null);
  const addRef = useRef<HTMLButtonElement>(null);
  const [focusRow, setFocusRow] = useState<number | null>(null);
  useEffect(() => {
    if (focusRow === null) return;
    const head = listRef.current?.querySelector<HTMLElement>(`[data-row="${focusRow}"] .qi-row-title`);
    head?.focus({ preventScroll: true });
    head?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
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
                    <span className="caps carbon num qi-row-title" id={headId} tabIndex={-1}>
                      {Noun} {n}
                    </span>
                    <button
                      type="button"
                      className="qi-icon-btn"
                      aria-label={s.remove(noun, n)}
                      onClick={() => {
                        emit(rowsRef.current.filter((r) => r.key !== row.key));
                        addRef.current?.focus();
                      }}
                    >
                      <Icon name="trash" />
                    </button>
                  </div>
                  {columns.map((column) => {
                    const fieldId = `${id}-${row.key}-${column.id}`;
                    const labelId = `${fieldId}-label`;
                    const columnLabel = tr(column.label, locale);
                    const cell = row.cells[column.id] ?? '';
                    const set = (text: string) =>
                      emit(
                        rowsRef.current.map((r) =>
                          r.key === row.key ? { ...r, cells: { ...r.cells, [column.id]: text } } : r,
                        ),
                      );
                    let control;
                    if (column.input === 'choice') {
                      control = (
                        <div className="qi-select-wrap">
                          <select id={fieldId} className="field qi-select" value={cell} onChange={(e) => set(e.target.value)}>
                            <option value="">{s.pick}</option>
                            {(column.choices ?? []).map((choice) => (
                              <option key={choice.value} value={choice.value}>
                                {tr(choice.label, locale)}
                              </option>
                            ))}
                          </select>
                          <span className="qi-select-chevron" aria-hidden="true">
                            <Icon name="chevron" small />
                          </span>
                        </div>
                      );
                    } else if (column.input === 'date') {
                      control = (
                        <DateField
                          id={fieldId}
                          labelledBy={labelId}
                          value={cell ? (ISO_DATE.test(cell) ? { exact: cell } : { approx: cell }) : undefined}
                          onChange={(next) => set(next?.exact ?? next?.approx ?? '')}
                        />
                      );
                    } else {
                      const field = (
                        <GrowText id={fieldId} maxLength={5_000} autoComplete="off" value={cell} onText={set} />
                      );
                      control = dictation ? (
                        <Dictate
                          compact
                          fieldLabel={`${Noun} ${n}, ${columnLabel}`}
                          target={{
                            questionId: id,
                            field: `row${n}.${column.id}`,
                            label: `${questionRef} ${noun} ${n} ${columnLabel}`,
                          }}
                          value={cell}
                          onChange={set}
                        >
                          {field}
                        </Dictate>
                      ) : (
                        field
                      );
                    }
                    return (
                      <div key={column.id} className="qi-cell">
                        <label className="label" htmlFor={fieldId} id={labelId}>
                          {columnLabel}
                        </label>
                        {control}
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
          emit([...rowsRef.current, row]);
          setFocusRow(row.key);
        }}
      >
        <Icon name="plus" />
        {s.add(noun)}
      </button>
    </div>
  );
}
