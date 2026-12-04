import type { BrainHealth } from '@legalpuente/schema';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { asBrainError, brainEndpoint, brainHealth, BrainError, DEFAULT_BRAIN_ENDPOINT } from './brainClient';

export type BrainStatus =
  | { state: 'idle' }
  | { state: 'checking' }
  | { state: 'ready'; health: BrainHealth }
  | { state: 'error'; error: BrainError };

interface BrainContextValue {
  /** Address of the library service. React state only: never stored, back to the default on reload. */
  endpoint: string;
  status: BrainStatus;
  /** Checks /health at `next` (or the current address); an address off this computer is refused. */
  connect(next?: string): void;
}

const BrainContext = createContext<BrainContextValue | null>(null);

/** Shared by the Library view and the draft case file, so both use the same address and connection state. */
export function BrainProvider({ children }: { children: ReactNode }) {
  const [endpoint, setEndpoint] = useState(DEFAULT_BRAIN_ENDPOINT);
  const [status, setStatus] = useState<BrainStatus>({ state: 'idle' });
  const controller = useRef<AbortController | null>(null);

  useEffect(() => () => controller.current?.abort(), []);

  const connect = useCallback(
    (next?: string) => {
      controller.current?.abort();
      let base: string;
      try {
        base = brainEndpoint(next ?? endpoint);
      } catch (error) {
        controller.current = null;
        setStatus({ state: 'error', error: asBrainError(error) });
        return;
      }
      const abort = new AbortController();
      controller.current = abort;
      setEndpoint(base);
      setStatus({ state: 'checking' });
      brainHealth(base, abort.signal).then(
        (health) => {
          if (controller.current === abort) setStatus({ state: 'ready', health });
        },
        (error: unknown) => {
          if (controller.current === abort && !abort.signal.aborted) setStatus({ state: 'error', error: asBrainError(error) });
        },
      );
    },
    [endpoint],
  );

  const value = useMemo(() => ({ endpoint, status, connect }), [endpoint, status, connect]);
  return <BrainContext.Provider value={value}>{children}</BrainContext.Provider>;
}

/** The library connection; checks it the first time any view needs it. */
export function useBrain(): BrainContextValue {
  const value = useContext(BrainContext);
  if (!value) throw new Error('useBrain outside BrainProvider');
  const { status, connect } = value;
  useEffect(() => {
    if (status.state === 'idle') connect();
  }, [status.state, connect]);
  return value;
}
