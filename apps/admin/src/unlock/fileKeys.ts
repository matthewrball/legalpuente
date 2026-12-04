import type { KeyRole } from '@legalpuente/schema';
import { useSyncExternalStore } from 'react';

/**
 * Keys this tab loaded from a key file during first setup, and whether each was saved to the member's passkey.
 * Only ids and roles: the keys themselves live in the case session. Lets the top bar confirm that the file is no
 * longer needed, or offer to save it again if that failed.
 */
export interface FileKey {
  role: KeyRole;
  kid: string;
  saved: boolean;
  /** The server refused the save (`not_a_holder`): this account may not save the key itself; retrying will not help. */
  refused: boolean;
}

let current: readonly FileKey[] = [];
const listeners = new Set<() => void>();

export const fileKeys = {
  get: (): readonly FileKey[] => current,
  set(next: readonly FileKey[]) {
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

export function useFileKeys(): readonly FileKey[] {
  return useSyncExternalStore(fileKeys.subscribe, fileKeys.get);
}
