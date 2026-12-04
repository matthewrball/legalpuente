import { useSyncExternalStore } from 'react';
import type { VerifiedMember } from '../passkey';

/**
 * This tab's verified member identity (see VerifiedMember): set when the member enrolls here or opens their key with
 * the passkey. Public data, so it outlives Bloquear; replaced on re-enrollment.
 */
let current: VerifiedMember | null = null;
const listeners = new Set<() => void>();

export const verifiedMember = {
  get: (): VerifiedMember | null => current,
  set(next: VerifiedMember | null) {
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

/** The verified identity for `email`, or null until the member enrolls or uses their passkey in this tab. */
export function useVerifiedMember(email: string): VerifiedMember | null {
  const member = useSyncExternalStore(verifiedMember.subscribe, verifiedMember.get);
  return member?.email === email ? member : null;
}
