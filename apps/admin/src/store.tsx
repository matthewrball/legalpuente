import {
  ConsentSignaturePayloadSchema,
  DEFAULT_LOCALE,
  IdentityPayloadSchema,
  openBytes,
  openJson,
  sealJson,
  sha256Hex,
  type AuditEntry,
  type CaseStatusValue,
  type CaseWorkPayload,
  type ConsentSignaturePayload,
  type EvidenceItem,
  type IdentityPayload,
  type Locale,
} from '@legalpuente/schema';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AdminApiError, adminApi } from './api';
import { KeyFileError, publicKeyOf, readKeyFile, type SessionKeys } from './keys';
import { isOpened, openCase, type OpenedCase, type UnreadableCase } from './model';

/** Keys and decrypted cases are dropped after this long without any input. */
const IDLE_LOCK_MS = 15 * 60 * 1000;

export type Session =
  | { state: 'checking' }
  | { state: 'denied'; reason: string }
  | { state: 'ready'; email: string };

export interface OpenedEvidence {
  blob: Blob;
  /** SHA-256 of the decrypted bytes matches the hash computed on the person's phone. */
  verified: boolean;
}

export interface RevealedIdentity {
  signature: ConsentSignaturePayload;
  identity: IdentityPayload | null;
}

interface AdminState {
  locale: Locale;
  setLocale(locale: Locale): void;
  session: Session;
  keys: SessionKeys;
  /** Loads a private key file into memory. Throws KeyFileError('wrong_role') if the file holds the other key. */
  loadKey(file: File, role: 'testimony' | 'identity'): Promise<void>;
  /** Forgets keys and every decrypted case. */
  lock(): void;
  cases: OpenedCase[];
  unreadable: UnreadableCase[];
  loading: boolean;
  loadError: string | null;
  refresh(): Promise<void>;
  saveWork(code: string, work: CaseWorkPayload): Promise<void>;
  setStatus(code: string, status: CaseStatusValue, message?: string): Promise<void>;
  /** Needs the identity key. Audited on the server. */
  revealIdentity(code: string): Promise<RevealedIdentity>;
  /** Fetches, decrypts and checks one evidence file. Audited on the server. */
  openEvidence(item: EvidenceItem): Promise<OpenedEvidence>;
  audit(code?: string): Promise<AuditEntry[]>;
}

const AdminContext = createContext<AdminState | null>(null);

export function AdminProvider({ children }: { children: ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>(() => (localStorage.getItem('lp-admin-locale') as Locale) || DEFAULT_LOCALE);
  const [session, setSession] = useState<Session>({ state: 'checking' });
  const [keys, setKeys] = useState<SessionKeys>({ testimony: null, identity: null });
  const [cases, setCases] = useState<OpenedCase[]>([]);
  const [unreadable, setUnreadable] = useState<UnreadableCase[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const keysRef = useRef(keys);
  keysRef.current = keys;

  const setLocale = useCallback((next: Locale) => {
    localStorage.setItem('lp-admin-locale', next);
    document.documentElement.lang = next;
    setLocaleState(next);
  }, []);

  useEffect(() => {
    adminApi
      .me()
      .then((email) => setSession({ state: 'ready', email }))
      .catch((error: unknown) =>
        setSession({ state: 'denied', reason: error instanceof AdminApiError ? error.code : 'unreachable' }),
      );
  }, []);

  const lock = useCallback(() => {
    setKeys({ testimony: null, identity: null });
    setCases([]);
    setUnreadable([]);
  }, []);

  useEffect(() => {
    if (!keys.testimony && !keys.identity) return;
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
  }, [keys.testimony, keys.identity, lock]);

  const refresh = useCallback(async () => {
    const key = keysRef.current.testimony;
    if (!key) return;
    setLoading(true);
    setLoadError(null);
    try {
      const opened = await Promise.all((await adminApi.cases()).map((record) => openCase(record, key)));
      setCases(opened.filter(isOpened));
      setUnreadable(opened.filter((c): c is UnreadableCase => !isOpened(c)));
    } catch (error) {
      setLoadError(error instanceof AdminApiError ? error.code : 'unreachable');
    } finally {
      setLoading(false);
    }
  }, []);

  const loadKey = useCallback(
    async (file: File, role: 'testimony' | 'identity') => {
      const key = await readKeyFile(file);
      if (key.role !== role) throw new KeyFileError('wrong_role');
      setKeys((k) => ({ ...k, [key.role]: key }));
      if (key.role === 'testimony') {
        keysRef.current = { ...keysRef.current, testimony: key };
        await refresh();
      }
    },
    [refresh],
  );

  const patchCase = useCallback((code: string, patch: (c: OpenedCase) => OpenedCase) => {
    setCases((list) => list.map((c) => (c.code === code ? patch(c) : c)));
  }, []);

  const saveWork = useCallback(
    async (code: string, work: CaseWorkPayload) => {
      const key = keysRef.current.testimony;
      if (!key || session.state !== 'ready') throw new Error('locked');
      await adminApi.saveWork(code, await sealJson(publicKeyOf(key), work));
      const at = new Date().toISOString();
      patchCase(code, (c) => ({ ...c, work, record: { ...c.record, workUpdatedAt: at, workUpdatedBy: session.email } }));
    },
    [patchCase, session],
  );

  const setStatus = useCallback(
    async (code: string, status: CaseStatusValue, message?: string) => {
      if (session.state !== 'ready') throw new Error('locked');
      const text = message?.trim() || undefined;
      await adminApi.setStatus(code, status, text);
      const at = new Date().toISOString();
      patchCase(code, (c) => ({
        ...c,
        record: {
          ...c.record,
          status,
          statusUpdatedAt: at,
          messages: text ? [...c.record.messages, { at, body: text, author: session.email }] : c.record.messages,
        },
      }));
    },
    [patchCase, session],
  );

  const revealIdentity = useCallback(async (code: string): Promise<RevealedIdentity> => {
    const key = keysRef.current.identity;
    if (!key) throw new Error('no_identity_key');
    const boxes = await adminApi.identity(code);
    return {
      signature: ConsentSignaturePayloadSchema.parse(await openJson(key.jwk, boxes.consentSignature)),
      identity: boxes.identity ? IdentityPayloadSchema.parse(await openJson(key.jwk, boxes.identity)) : null,
    };
  }, []);

  const openEvidence = useCallback(async (item: EvidenceItem): Promise<OpenedEvidence> => {
    const key = keysRef.current.testimony;
    if (!key) throw new Error('locked');
    const bytes = await openBytes(key.jwk, item.cipher, await adminApi.evidence(item.uploadId));
    return { blob: new Blob([bytes], { type: item.mimeType }), verified: (await sha256Hex(bytes)) === item.sha256 };
  }, []);

  const value = useMemo<AdminState>(
    () => ({
      locale,
      setLocale,
      session,
      keys,
      loadKey,
      lock,
      cases,
      unreadable,
      loading,
      loadError,
      refresh,
      saveWork,
      setStatus,
      revealIdentity,
      openEvidence,
      audit: adminApi.audit,
    }),
    [locale, setLocale, session, keys, loadKey, lock, cases, unreadable, loading, loadError, refresh, saveWork, setStatus, revealIdentity, openEvidence],
  );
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

