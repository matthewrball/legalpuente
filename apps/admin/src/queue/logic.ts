/**
 * Pure queue logic: search, filters, sort and grouping over decrypted cases. Nothing here stores or sends
 * case content; the search index lives in a WeakMap tied to each case object and dies with it.
 */
import {
  CASE_STATUSES,
  VIOLATION_CATEGORIES,
  type Answer,
  type Answers,
  type CaseStatusValue,
  type Locale,
  type Localized,
  type Question,
} from '@legalpuente/schema';
import { STATUS_LABEL } from '../case/strings';
import type { OpenedCase } from '../model';
import { clusterCases, clusterReason, fold, questionsOf, type SimilarityReason } from '../similarity';

export type SortKey = 'urgent' | 'newest' | 'oldest' | 'updated';
export type GroupKey = 'none' | 'status' | 'instrument' | 'group' | 'related';

export interface Filters {
  statuses: readonly CaseStatusValue[];
  /** Kind keys from `kindOf`. */
  kinds: readonly string[];
  /** Org group keys from `groupKey`. */
  groups: readonly string[];
  urgentOnly: boolean;
}

export const NO_FILTERS: Filters = { statuses: [], kinds: [], groups: [], urgentOnly: false };

export function activeFilterCount(f: Filters): number {
  return f.statuses.length + f.kinds.length + f.groups.length + (f.urgentOnly ? 1 : 0);
}

/** "El Chipote, 2018" and "el chipote,  2018" are the same group. */
export function groupKey(name: string): string {
  return fold(name).trim().replace(/\s+/g, ' ');
}

/** Category when the case has one, else its instrument. */
export function kindOf(item: OpenedCase): string {
  return item.category ? item.category.id : `instrument:${item.instrument.id}`;
}

export function kindLabel(item: OpenedCase): Localized {
  return item.category?.label ?? item.instrument.title;
}

export function lastActivity(item: OpenedCase): string {
  const { receivedAt, statusUpdatedAt, workUpdatedAt } = item.record;
  return [receivedAt, statusUpdatedAt, workUpdatedAt ?? ''].reduce((a, b) => (b > a ? b : a));
}

const nameCache = new WeakMap<readonly OpenedCase[], Map<string, string>>();

/** Team group key → how it is shown: the most used spelling, ties going to the earliest received case. */
function groupNames(all: readonly OpenedCase[]): Map<string, string> {
  const cached = nameCache.get(all);
  if (cached) return cached;
  const spellings = new Map<string, Map<string, { count: number; first: string }>>();
  for (const c of all) {
    for (const name of c.work.groups) {
      const key = groupKey(name);
      const forKey = spellings.get(key) ?? new Map<string, { count: number; first: string }>();
      const entry = forKey.get(name) ?? { count: 0, first: c.record.receivedAt };
      entry.count++;
      if (c.record.receivedAt < entry.first) entry.first = c.record.receivedAt;
      forKey.set(name, entry);
      spellings.set(key, forKey);
    }
  }
  const names = new Map<string, string>();
  for (const [key, forKey] of spellings) {
    const [best] = [...forKey].sort(([, a], [, b]) => b.count - a.count || a.first.localeCompare(b.first));
    names.set(key, best![0]);
  }
  nameCache.set(all, names);
  return names;
}

/** The case's team groups as [key, shown name], one per distinct key; names are shared across `all`. */
export function orgGroups(item: OpenedCase, all: readonly OpenedCase[]): [string, string][] {
  const names = groupNames(all);
  const seen = new Map<string, string>();
  for (const name of item.work.groups) {
    const key = groupKey(name);
    if (!seen.has(key)) seen.set(key, names.get(key) ?? name);
  }
  return [...seen];
}

const UNITS: [Intl.RelativeTimeFormatUnit, number][] = [
  ['year', 365 * 24 * 3600],
  ['month', 30 * 24 * 3600],
  ['week', 7 * 24 * 3600],
  ['day', 24 * 3600],
  ['hour', 3600],
  ['minute', 60],
];

const relativeFormats = new Map<Locale, Intl.RelativeTimeFormat>();
const absoluteFormats = new Map<Locale, Intl.DateTimeFormat>();

/** "hace 3 días" / "3 days ago"; "ahora" under a minute. */
export function relativeTime(iso: string, now: number, locale: Locale): string {
  const seconds = Math.round((new Date(iso).getTime() - now) / 1000);
  let format = relativeFormats.get(locale);
  if (!format) {
    format = new Intl.RelativeTimeFormat(locale, { numeric: 'auto' });
    relativeFormats.set(locale, format);
  }
  for (const [unit, size] of UNITS) {
    if (Math.abs(seconds) >= size) return format.format(Math.trunc(seconds / size), unit);
  }
  return format.format(0, 'second');
}

/** "14 de julio de 2018, 10:32". */
export function absoluteTime(iso: string, locale: Locale): string {
  let format = absoluteFormats.get(locale);
  if (!format) {
    format = new Intl.DateTimeFormat(locale, { dateStyle: 'long', timeStyle: 'short' });
    absoluteFormats.set(locale, format);
  }
  return format.format(new Date(iso));
}

// ---------------------------------------------------------------------------------------------------------
// Search

function answerText(answer: Answer, q: Question | undefined, out: string[]) {
  switch (answer.kind) {
    case 'text':
      out.push(answer.text);
      break;
    case 'date':
      if (answer.exact) out.push(answer.exact);
      if (answer.approx) out.push(answer.approx);
      break;
    case 'number':
      out.push(String(answer.value));
      break;
    case 'choice':
      for (const value of answer.values) {
        const choice = q && 'choices' in q ? q.choices.find((c) => c.value === value) : undefined;
        out.push(choice ? `${choice.label.es} ${choice.label.en}` : value);
      }
      out.push(...Object.values(answer.specify ?? {}));
      break;
    case 'table':
      for (const row of answer.rows) {
        for (const [col, cell] of Object.entries(row)) {
          const column = q?.input === 'table' ? q.columns.find((c) => c.id === col) : undefined;
          const choice = column?.choices?.find((c) => c.value === cell);
          out.push(choice ? `${choice.label.es} ${choice.label.en}` : cell);
        }
      }
      break;
    case 'declined':
      break;
  }
}

function addAnswers(answers: Answers, questions: Map<string, Question>, out: string[]) {
  for (const [id, answer] of Object.entries(answers)) answerText(answer, questions.get(id), out);
}

const haystacks = new WeakMap<OpenedCase, string>();

/** Folded text of everything decrypted for the case: code, kind, answers, staff work, evidence notes, messages. */
function haystack(item: OpenedCase): string {
  let text = haystacks.get(item);
  if (text !== undefined) return text;
  const questions = questionsOf(item.instrument);
  const label = kindLabel(item);
  const out = [item.code, item.code.replace(/-/g, ''), label.es, label.en, item.instrument.title.es, item.instrument.title.en];
  addAnswers(item.testimony.answers, questions, out);
  addAnswers(item.work.staffAnswers, questions, out);
  out.push(item.work.notes, ...item.work.groups);
  for (const e of item.testimony.evidence) if (e.description) out.push(e.description);
  for (const m of item.record.messages) out.push(m.body);
  text = fold(out.join('\n'));
  haystacks.set(item, text);
  return text;
}

/** Every word of the query appears somewhere in the case (accent- and case-insensitive). */
export function matchesSearch(item: OpenedCase, query: string): boolean {
  const terms = fold(query).split(/\s+/).filter(Boolean);
  if (terms.length === 0) return true;
  const text = haystack(item);
  return terms.every((t) => text.includes(t));
}

// ---------------------------------------------------------------------------------------------------------
// Filter, sort, group

export function applyFilters(cases: readonly OpenedCase[], f: Filters, query: string): OpenedCase[] {
  return cases.filter(
    (c) =>
      (f.statuses.length === 0 || f.statuses.includes(c.record.status)) &&
      (f.kinds.length === 0 || f.kinds.includes(kindOf(c))) &&
      (f.groups.length === 0 || c.work.groups.some((g) => f.groups.includes(groupKey(g)))) &&
      (!f.urgentOnly || c.testimony.urgent) &&
      matchesSearch(c, query),
  );
}

export function sortCases(list: readonly OpenedCase[], sort: SortKey): OpenedCase[] {
  const newest = (a: OpenedCase, b: OpenedCase) =>
    b.record.receivedAt.localeCompare(a.record.receivedAt) || a.code.localeCompare(b.code);
  const compare: Record<SortKey, (a: OpenedCase, b: OpenedCase) => number> = {
    urgent: (a, b) => Number(b.testimony.urgent) - Number(a.testimony.urgent) || newest(a, b),
    newest,
    oldest: (a, b) => -newest(a, b),
    updated: (a, b) => lastActivity(b).localeCompare(lastActivity(a)) || newest(a, b),
  };
  return [...list].sort(compare[sort]);
}

export interface FilterOption {
  key: string;
  label: Localized;
  count: number;
}

/** Status, kind and org-group options present across all cases, with counts. */
export function filterOptions(cases: readonly OpenedCase[]): {
  statuses: FilterOption[];
  kinds: FilterOption[];
  groups: FilterOption[];
} {
  const statusCount = new Map<CaseStatusValue, number>();
  const kinds = new Map<string, FilterOption>();
  const groups = new Map<string, FilterOption>();
  for (const c of cases) {
    statusCount.set(c.record.status, (statusCount.get(c.record.status) ?? 0) + 1);
    const kind = kinds.get(kindOf(c)) ?? { key: kindOf(c), label: kindLabel(c), count: 0 };
    kind.count++;
    kinds.set(kind.key, kind);
    for (const [key, name] of orgGroups(c, cases)) {
      const group = groups.get(key) ?? { key, label: { es: name, en: name }, count: 0 };
      group.count++;
      groups.set(key, group);
    }
  }
  const kindOrder = (key: string) => {
    const i = VIOLATION_CATEGORIES.findIndex((c) => c.id === key);
    return i === -1 ? VIOLATION_CATEGORIES.length : i;
  };
  return {
    statuses: CASE_STATUSES.filter((s) => statusCount.has(s)).map((s) => ({
      key: s,
      label: { es: STATUS_LABEL.es[s], en: STATUS_LABEL.en[s] },
      count: statusCount.get(s)!,
    })),
    kinds: [...kinds.values()].sort((a, b) => kindOrder(a.key) - kindOrder(b.key) || a.key.localeCompare(b.key)),
    groups: [...groups.values()].sort((a, b) => b.count - a.count || a.label.es.localeCompare(b.label.es)),
  };
}

export interface CaseGroup {
  key: string;
  label: Localized;
  /** For related-case groups: why these cases belong together. */
  reason?: SimilarityReason;
  items: OpenedCase[];
}

const UNGROUPED: Localized = { es: 'Sin grupo', en: 'No group' };
const UNRELATED: Localized = { es: 'Sin casos relacionados', en: 'No related cases' };
const GENERAL_KIND: Localized = { es: 'Registro general', en: 'General record' };

/**
 * Splits an already filtered and sorted list into labelled groups, keeping the list order inside each group.
 * `all` is the full case list: related-case clusters are computed on it so they do not shift while filtering.
 */
export function groupCases(list: readonly OpenedCase[], all: readonly OpenedCase[], by: GroupKey): CaseGroup[] {
  if (by === 'none') return [{ key: 'all', label: { es: '', en: '' }, items: [...list] }];

  if (by === 'related') {
    const placed = new Set<OpenedCase>();
    const groups: CaseGroup[] = [];
    for (const cluster of clusterCases(all)) {
      const members = new Set(cluster);
      const items = list.filter((c) => members.has(c));
      if (items.length === 0) continue;
      for (const c of items) placed.add(c);
      const reason = clusterReason(all, cluster);
      groups.push({
        key: `cluster:${cluster[0]!.code}`,
        label: reason?.label ?? { es: 'Casos relacionados', en: 'Related cases' },
        reason,
        items,
      });
    }
    const rest = list.filter((c) => !placed.has(c));
    if (rest.length > 0) groups.push({ key: 'unrelated', label: UNRELATED, items: rest });
    return groups;
  }

  const buckets = new Map<string, CaseGroup>();
  const put = (key: string, label: Localized, item: OpenedCase) => {
    const bucket = buckets.get(key) ?? { key, label, items: [] };
    bucket.items.push(item);
    buckets.set(key, bucket);
  };
  for (const c of list) {
    if (by === 'status') {
      put(c.record.status, { es: STATUS_LABEL.es[c.record.status], en: STATUS_LABEL.en[c.record.status] }, c);
    } else if (by === 'instrument') {
      const category = c.instrument.id === 'general' ? undefined : VIOLATION_CATEGORIES.find((v) => v.instrument === c.instrument.id);
      put(c.instrument.id, category?.label ?? GENERAL_KIND, c);
    } else if (c.work.groups.length === 0) {
      put('', UNGROUPED, c);
    } else {
      for (const [key, name] of orgGroups(c, all)) put(`group:${key}`, { es: name, en: name }, c);
    }
  }
  const groups = [...buckets.values()];
  if (by === 'status') groups.sort((a, b) => CASE_STATUSES.indexOf(a.key as CaseStatusValue) - CASE_STATUSES.indexOf(b.key as CaseStatusValue));
  if (by === 'instrument') {
    const order = (key: string) => VIOLATION_CATEGORIES.findIndex((v) => v.instrument === key);
    groups.sort((a, b) => order(a.key) - order(b.key));
  }
  if (by === 'group') groups.sort((a, b) => (a.key === '' ? 1 : b.key === '' ? -1 : b.items.length - a.items.length || a.label.es.localeCompare(b.label.es)));
  return groups;
}
