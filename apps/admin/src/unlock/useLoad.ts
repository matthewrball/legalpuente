import { useCallback, useEffect, useRef, useState } from 'react';
import { AdminApiError } from '../api';
import { memberCode } from './fingerprint';

export interface Loaded<T> {
  /** The last value that loaded; kept while reloading so the page does not flash. */
  value: T | null;
  phase: 'loading' | 'ready' | 'error';
  code: string | null;
}

/** Loads on mount and on `reload()`; a response that a newer reload overtook is dropped. */
export function useLoad<T>(load: () => Promise<T>): [Loaded<T>, () => Promise<void>] {
  const [state, setState] = useState<Loaded<T>>({ value: null, phase: 'loading', code: null });
  const latest = useRef(0);
  const loader = useRef(load);
  loader.current = load;
  const reload = useCallback(async () => {
    const id = ++latest.current;
    setState((s) => ({ ...s, phase: 'loading', code: null }));
    try {
      const value = await loader.current();
      if (id === latest.current) setState({ value, phase: 'ready', code: null });
    } catch (error) {
      if (id === latest.current) {
        setState((s) => ({ ...s, phase: 'error', code: error instanceof AdminApiError ? error.code : 'unreachable' }));
      }
    }
  }, []);
  useEffect(() => {
    void reload();
  }, [reload]);
  return [state, reload];
}

type MemberKey = { kid: string; publicJwk: { x: string; y: string } };
const keyOf = (m: MemberKey) => `${m.kid}:${m.publicJwk.x}:${m.publicJwk.y}`;

/** Verification code of each member key, computed as members appear. Keyed by the whole key, not just its id. */
export function useMemberCodes(members: readonly MemberKey[]): (member: MemberKey) => string | undefined {
  const [codes, setCodes] = useState<ReadonlyMap<string, string>>(new Map());
  useEffect(() => {
    const missing = members.filter((m) => !codes.has(keyOf(m)));
    if (!missing.length) return;
    let live = true;
    Promise.all(missing.map(async (m) => [keyOf(m), await memberCode(m.kid, m.publicJwk)] as const)).then((pairs) => {
      if (live) setCodes((prev) => new Map([...prev, ...pairs]));
    });
    return () => {
      live = false;
    };
  }, [members, codes]);
  return (member) => codes.get(keyOf(member));
}
