import type { Locale } from '@legalpuente/schema';
import { S } from './strings';

/**
 * Whether the open case has unsaved staff work. The case view sets it; anything that moves to another case
 * (the queue, j/k, related links) asks `confirmLeave` first so typed work is not dropped silently.
 */
let dirty = false;

export function setCaseDirty(next: boolean) {
  dirty = next;
}

export function confirmLeave(locale: Locale): boolean {
  return !dirty || window.confirm(S[locale].leaveUnsaved);
}
