import {
  type AuditEntry,
  type CaseStatusValue,
  type CaseWorkPayload,
  type EvidenceItem,
  type Locale,
  type PrivateKeyFile,
} from '@legalpuente/schema';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { AdminApiError, adminApi } from './api';
import type { SessionKeys } from './keys';
import type { OpenedCase, UnreadableCase } from './model';
import { clearAskThread } from './library/askThread';
import { stopCaseEmbedding } from './library/caseSources';
import { CaseSession, SessionLockedError, type OpenedEvidence, type RevealedIdentity } from './session';

/** Keys and decrypted cases are dropped after this long without any input. */
const IDLE_LOCK_MS = 15 * 60 * 1000;

export type Session =
  | { state: 'checking' }
  | { state: 'denied'; reason: string }
  | { state: 'ready'; email: string };

interface AdminState {
  locale: Locale;
  setLocale(locale: Locale): void;
  session: Session;
  keys: SessionKeys;
  /** Installs keys from any source (passkey grants); refused with SessionLockedError if locked meanwhile. */
  unlock(load: () => Promise<readonly PrivateKeyFile[]>): Promise<void>;
  /** Forgets keys and every decrypted case, including anything still being fetched or decrypted. */
  lock(): void;
  cases: OpenedCase[];
  unreadable: UnreadableCase[];
  loading: boolean;
  loadError: string | null;
  refresh(): Promise<void>;
  saveWork(code: string, work: CaseWorkPayload): Promise<void>;
  setStatus(code: string, status: CaseStatusValue): Promise<void>;
  /** Needs the identity key. Audited on the server. */
  revealIdentity(code: string): Promise<RevealedIdentity>;
  /** Fetches, decrypts and checks one evidence file. Audited on the server. */
  openEvidence(item: EvidenceItem): Promise<OpenedEvidence>;
  audit(code?: string): Promise<AuditEntry[]>;
}

const AdminContext = createContext<AdminState | null>(null);

const errorCode = (error: unknown) => (error instanceof AdminApiError ? error.code : 'unreachable');

/** The staff portal opens in English until someone picks Español; the choice is remembered on this computer. */
const PORTAL_DEFAULT_LOCALE: Locale = 'en';
const storedLocale = (): Locale => {
  const saved = localStorage.getItem('lp-admin-locale');
  return saved === 'es' || saved === 'en' ? saved : PORTAL_DEFAULT_LOCALE;
};

export function AdminProvider({ children }: { children: ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>(storedLocale);
  const [session, setSession] = useState<Session>({ state: 'checking' });
  const [cases] = useState(() => new CaseSession(adminApi, errorCode));
  const state = useSyncExternalStore(cases.subscribe, cases.getState);

  const setLocale = useCallback((next: Locale) => {
    localStorage.setItem('lp-admin-locale', next);
    setLocaleState(next);
  }, []);
  useEffect(() => {
    document.documentElement.lang = locale;
    document.title = locale === 'es' ? 'LegalPuente · Equipo' : 'LegalPuente · Staff';
  }, [locale]);

  useEffect(() => {
    adminApi
      .me()
      .then((email) => setSession({ state: 'ready', email }))
      .catch((error: unknown) => setSession({ state: 'denied', reason: errorCode(error) }));
  }, []);

  const unlocked = Boolean(state.keys.testimony || state.keys.identity);
  // Locking (button or idle) also forgets the Ask conversation, since questions may carry case details, and stops
  // and forgets the embedding of the cases for Ask.
  const wasUnlocked = useRef(unlocked);
  useEffect(() => {
    if (wasUnlocked.current && !unlocked) {
      clearAskThread();
      stopCaseEmbedding();
    }
    wasUnlocked.current = unlocked;
  }, [unlocked]);
  useEffect(() => {
    if (!unlocked) return;
    const lock = () => cases.lock();
    let timer = setTimeout(lock, IDLE_LOCK_MS);
    const reset = () => {
      clearTimeout(timer);
      timer = setTimeout(lock, IDLE_LOCK_MS);
    };
    const events = ['pointerdown', 'keydown', 'wheel'] as const;
    for (const e of events) window.addEventListener(e, reset, { passive: true });
    return () => {
      clearTimeout(timer);
      for (const e of events) window.removeEventListener(e, reset);
    };
  }, [unlocked, cases]);

  const value = useMemo<AdminState>(() => {
    const author = () => {
      if (session.state !== 'ready') throw new SessionLockedError();
      return session.email;
    };
    return {
      locale,
      setLocale,
      session,
      ...state,
      unlock: (load) => cases.unlock(load),
      lock: () => cases.lock(),
      refresh: () => cases.refresh(),
      saveWork: (code, work) => cases.saveWork(code, work, author()),
      setStatus: (code, status) => cases.setStatus(code, status),
      revealIdentity: (code) => cases.revealIdentity(code),
      openEvidence: (item) => cases.openEvidence(item),
      audit: adminApi.audit,
    };
  }, [locale, setLocale, session, state, cases]);
  return <AdminContext.Provider value={value}>{children}</AdminContext.Provider>;
}

export function useAdmin(): AdminState {
  const value = useContext(AdminContext);
  if (!value) throw new Error('useAdmin outside AdminProvider');
  return value;
}

export type Strings<T> = Record<Locale, T>;

export function useStrings<T>(dict: Strings<T>): T {
  return dict[useAdmin().locale];
}
