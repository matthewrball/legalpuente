import { useSyncExternalStore } from 'react';

// Set when the person jumps from the review screen to change a part, so every screen until they are back on the
// review offers a direct way back instead of stepping through the rest of the form. Not persisted: after a reload
// the person simply continues.

let active = false;
const listeners = new Set<() => void>();

export function setReturnToReview(next: boolean): void {
  if (active === next) return;
  active = next;
  for (const listener of listeners) listener();
}

export function useReturnToReview(): boolean {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => active,
  );
}
