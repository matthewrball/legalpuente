import { CASE_STATUSES, type CaseStatusValue } from '@legalpuente/schema';
import { useSyncExternalStore } from 'react';
import type { OpenedCase } from '../model';

/**
 * The case view chosen in the sidebar (Todos, Urgentes or one status). Lives in memory for this tab only, like
 * everything else the portal opens; the queue applies it before its own search and filters.
 */
export type CaseView = 'all' | 'urgent' | CaseStatusValue;

/** Views listed in the sidebar: all, urgent, then every status in workflow order. */
export const SIDEBAR_VIEWS: readonly CaseView[] = ['all', 'urgent', ...CASE_STATUSES];

export function inView(item: OpenedCase, view: CaseView): boolean {
  if (view === 'all') return true;
  if (view === 'urgent') return item.testimony.urgent && item.record.status !== 'closed';
  return item.record.status === view;
}

export function viewCounts(cases: readonly OpenedCase[]): Record<CaseView, number> {
  const counts = Object.fromEntries(SIDEBAR_VIEWS.map((v) => [v, 0])) as Record<CaseView, number>;
  for (const item of cases) for (const view of SIDEBAR_VIEWS) if (inView(item, view)) counts[view] = (counts[view] ?? 0) + 1;
  return counts;
}

let current: CaseView = 'all';
const listeners = new Set<() => void>();

export const caseView = {
  get: (): CaseView => current,
  set(next: CaseView) {
    if (next === current) return;
    current = next;
    for (const listener of listeners) listener();
  },
  subscribe(listener: () => void) {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },
};

export function useCaseView(): CaseView {
  return useSyncExternalStore(caseView.subscribe, caseView.get);
}
