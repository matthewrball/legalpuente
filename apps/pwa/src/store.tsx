import { DEFAULT_LOCALE, type Answer, type Locale, type SubmissionReceipt } from '@legalpuente/schema';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { QUICK_EXIT_URL } from './config';
import { newDraft, stepIndexOf, stepKey, stepsFor, type Draft, type Step } from './draft';
import { newConfirmationNumber } from './secret';
import { MissingEvidenceError } from './evidence';
import * as vault from './vault';

export type Screen =
  | { name: 'home' }
  /** Enter the PIN to reopen a saved draft. */
  | { name: 'unlock' }
  /** Inside the instrument; the current step is `draft.at`. */
  | { name: 'flow' }
  /** Last check, then send. */
  | { name: 'finish' }
  /** After sending. `addition`: the draft added to a case already sent, under that case's number. */
  | { name: 'receipt'; receipt: SubmissionReceipt; confirmationNumber: string; addition: boolean }
  /** Enter a confirmation number to add information to a case already sent. */
  | { name: 'add' };

interface AppApi {
  locale: Locale;
  setLocale(locale: Locale): void;
  screen: Screen;
  show(screen: Screen): void;
  draft: Draft | null;
  /** Ordered steps for the current draft (empty without a draft). */
  steps: Step[];
  /** Index of `draft.at` in `steps`. */
  stepIndex: number;
  /** True when the draft is saved encrypted on the device (a PIN was set). */
  persisted: boolean;
  /** `addTo`: confirmation number (already checked) of the case this draft adds to. */
  startDraft(categoryId: string, addTo?: string): void;
  /** Protect the current draft with a PIN and start saving it. */
  protectDraft(pin: string): Promise<void>;
  /** Reopen the saved draft. Throws vault.WrongPinError. */
  unlock(pin: string): Promise<void>;
  updateDraft(change: (draft: Draft) => Draft): void;
  setAnswer(questionId: string, answer: Answer | undefined): void;
  goTo(key: string): void;
  next(): void;
  back(): void;
  putEvidence(id: string, bytes: Uint8Array<ArrayBuffer>): Promise<void>;
  readEvidence(id: string): Promise<Uint8Array<ArrayBuffer>>;
  removeEvidence(id: string): Promise<void>;
  /** Erase the draft, evidence and PIN from the device and return home. */
  wipe(): Promise<void>;
  quickExit(): void;
}

const AppContext = createContext<AppApi | null>(null);

/** Lock the draft again after the app has been in the background this long. */
const AUTO_LOCK_MS = 2 * 60 * 1000;

function initialLocale(): Locale {
  const stored = localStorage.getItem('lp.locale');
  return stored === 'es' || stored === 'en' ? stored : DEFAULT_LOCALE;
}

export function AppProvider({ children }: { children: ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>(initialLocale);
  const [screen, setScreen] = useState<Screen>({ name: 'home' });
  const [draft, setDraft] = useState<Draft | null>(null);
  const [key, setKey] = useState<CryptoKey | null>(null);
  /** Evidence bytes when the draft is not persisted. */
  const memoryBlobs = useRef(new Map<string, Uint8Array<ArrayBuffer>>());

  const setLocale = useCallback((next: Locale) => {
    setLocaleState(next);
    localStorage.setItem('lp.locale', next);
    document.documentElement.lang = next;
  }, []);

  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);

  // Save the encrypted draft shortly after each change.
  useEffect(() => {
    if (!draft || !key) return;
    const timer = setTimeout(() => void vault.saveJson(key, 'draft', draft), 400);
    return () => clearTimeout(timer);
  }, [draft, key]);

  // Auto-lock: drop the key and the plaintext draft after a long time in the background.
  useEffect(() => {
    let hiddenAt = 0;
    const onVisibility = () => {
      if (document.hidden) {
        hiddenAt = Date.now();
      } else if (key && hiddenAt && Date.now() - hiddenAt > AUTO_LOCK_MS) {
        setKey(null);
        setDraft(null);
        setScreen({ name: 'unlock' });
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, [key]);

  const steps = useMemo(() => (draft ? stepsFor(draft) : []), [draft]);
  const stepIndex = useMemo(() => (draft ? stepIndexOf(steps, draft.at) : -1), [draft, steps]);

  const updateDraft = useCallback((change: (d: Draft) => Draft) => {
    setDraft((d) => (d ? change(d) : d));
  }, []);

  const goTo = useCallback(
    (at: string) => {
      updateDraft((d) => ({ ...d, at }));
      window.scrollTo({ top: 0 });
    },
    [updateDraft],
  );

  const api: AppApi = {
    locale,
    setLocale,
    screen,
    show: setScreen,
    draft,
    steps,
    stepIndex,
    persisted: key !== null,
    startDraft(categoryId, addTo) {
      memoryBlobs.current.clear();
      setKey(null);
      setDraft(newDraft(categoryId, locale, addTo));
      setScreen({ name: 'flow' });
    },
    async protectDraft(pin) {
      const k = await vault.createVault(pin);
      for (const [id, bytes] of memoryBlobs.current) await vault.saveBlob(k, id, bytes);
      memoryBlobs.current.clear();
      if (draft) await vault.saveJson(k, 'draft', draft);
      setKey(k);
    },
    async unlock(pin) {
      const k = await vault.unlockVault(pin);
      const saved = await vault.loadJson<Draft>(k, 'draft');
      setKey(k);
      if (saved) {
        // Drafts saved before confirmation numbers existed get theirs now.
        setDraft({ ...saved, confirmationNumber: saved.confirmationNumber ?? newConfirmationNumber() });
        setLocale(saved.locale);
        setScreen({ name: 'flow' });
      } else {
        setScreen({ name: 'home' });
      }
    },
    updateDraft,
    setAnswer(questionId, answer) {
      updateDraft((d) => {
        const answers = { ...d.answers };
        if (answer === undefined) delete answers[questionId];
        else answers[questionId] = answer;
        return { ...d, answers };
      });
    },
    goTo,
    next() {
      const following = steps[stepIndex + 1];
      if (following) goTo(stepKey(following));
      else setScreen({ name: 'finish' });
    },
    back() {
      const previous = steps[stepIndex - 1];
      if (previous) goTo(stepKey(previous));
      else setScreen({ name: 'home' });
    },
    async putEvidence(id, bytes) {
      if (key) await vault.saveBlob(key, id, bytes);
      else memoryBlobs.current.set(id, bytes);
    },
    async readEvidence(id) {
      if (key) return vault.loadBlob(key, id);
      const bytes = memoryBlobs.current.get(id);
      if (!bytes) throw new MissingEvidenceError(id);
      return bytes;
    },
    async removeEvidence(id) {
      if (key) await vault.deleteBlob(id);
      memoryBlobs.current.delete(id);
    },
    async wipe() {
      await vault.wipeVault();
      memoryBlobs.current.clear();
      setKey(null);
      setDraft(null);
      setScreen({ name: 'home' });
    },
    quickExit() {
      memoryBlobs.current.clear();
      setKey(null);
      setDraft(null);
      window.location.replace(QUICK_EXIT_URL);
    },
  };

  return <AppContext.Provider value={api}>{children}</AppContext.Provider>;
}

export function useApp(): AppApi {
  const api = useContext(AppContext);
  if (!api) throw new Error('useApp outside AppProvider');
  return api;
}

/** Per-component UI copy, one object per locale. */
export type Strings<T> = Record<Locale, T>;

export function useStrings<T>(dict: Strings<T>): T {
  return dict[useApp().locale];
}
