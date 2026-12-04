/**
 * Keys and decrypted cases for one staff session, outside React so the lock guarantees are testable.
 *
 * Loading a key and fetching the case list capture the session generation before they await and commit only
 * if it is unchanged. `lock()` and loading a testimony key bump the generation, so a key file or case list
 * still in flight can never bring plaintext back after Bloquear, or show one key's cases after another key.
 */
import {
  ConsentSignaturePayloadSchema,
  IdentityPayloadSchema,
  openBytes,
  openJson,
  sealJson,
  sha256Hex,
  type AdminCase,
  type CaseStatusValue,
  type CaseWorkPayload,
  type ConsentSignaturePayload,
  type EvidenceItem,
  type IdentityPayload,
  type PrivateKeyFile,
  type SealedBox,
} from '@legalpuente/schema';
import { publicKeyOf, type SessionKeys } from './keys';
import { isOpened, openCase, type OpenedCase, type UnreadableCase } from './model';

export interface SessionState {
  keys: SessionKeys;
  cases: OpenedCase[];
  unreadable: UnreadableCase[];
  loading: boolean;
  loadError: string | null;
}

/** The admin API calls the session needs (`adminApi` in api.ts). */
export interface CaseSessionApi {
  cases(): Promise<AdminCase[]>;
  saveWork(code: string, work: SealedBox): Promise<void>;
  setStatus(code: string, status: CaseStatusValue, message?: string): Promise<void>;
  identity(code: string): Promise<{ consentSignature: SealedBox; identity: SealedBox | null }>;
  evidence(uploadId: string): Promise<Uint8Array<ArrayBuffer>>;
}

export interface OpenedEvidence {
  blob: Blob;
  /** SHA-256 of the decrypted bytes matches the hash computed on the person's phone. */
  verified: boolean;
}

export interface RevealedIdentity {
  signature: ConsentSignaturePayload;
  identity: IdentityPayload | null;
}

/** The session was locked (or its testimony key replaced) while the operation was in flight. */
export class SessionLockedError extends Error {
  constructor() {
    super('locked');
  }
}

const LOCKED: SessionState = {
  keys: { testimony: null, identity: null },
  cases: [],
  unreadable: [],
  loading: false,
  loadError: null,
};

export class CaseSession {
  #state: SessionState = LOCKED;
  #generation = 0;
  #refreshSeq = 0;
  readonly #listeners = new Set<() => void>();

  constructor(
    private readonly api: CaseSessionApi,
    /** Maps a failed fetch to the error code shown in the queue. */
    private readonly errorCode: (error: unknown) => string,
  ) {}

  getState = (): SessionState => this.#state;

  subscribe = (listener: () => void): (() => void) => {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  };

  /** Forgets keys and every decrypted case, and voids everything still in flight. */
  lock(): void {
    this.#generation++;
    this.#commit(LOCKED);
  }

  /**
   * Installs the keys `load` produces (a key file, or grants opened with a passkey). Throws SessionLockedError if
   * the session was locked while they were loading, so a slow unlock can never undo Bloquear.
   */
  async unlock(load: () => Promise<readonly PrivateKeyFile[]>): Promise<void> {
    const generation = this.#generation;
    const keys = await load();
    if (generation !== this.#generation) throw new SessionLockedError();
    const testimony = keys.find((k) => k.role === 'testimony');
    const identity = keys.find((k) => k.role === 'identity') ?? this.#state.keys.identity;
    if (!testimony) {
      this.#commit({ keys: { ...this.#state.keys, identity } });
      return;
    }
    // A testimony key starts a new session: nothing decrypted with a previous key may survive or arrive late.
    this.#generation++;
    this.#commit({ keys: { testimony, identity }, cases: [], unreadable: [], loadError: null });
    await this.refresh();
  }

  async refresh(): Promise<void> {
    const key = this.#state.keys.testimony;
    if (!key) return;
    const generation = this.#generation;
    const seq = ++this.#refreshSeq;
    const current = () => generation === this.#generation && seq === this.#refreshSeq;
    this.#commit({ loading: true, loadError: null });
    try {
      const opened = await Promise.all((await this.api.cases()).map((record) => openCase(record, key)));
      if (!current()) return;
      this.#commit({
        cases: opened.filter(isOpened),
        unreadable: opened.filter((c): c is UnreadableCase => !isOpened(c)),
        loading: false,
      });
    } catch (error) {
      if (current()) this.#commit({ loadError: this.errorCode(error), loading: false });
    }
  }

  async saveWork(code: string, work: CaseWorkPayload, author: string): Promise<void> {
    const key = this.#state.keys.testimony;
    if (!key) throw new SessionLockedError();
    await this.api.saveWork(code, await sealJson(publicKeyOf(key), work));
    const at = new Date().toISOString();
    this.#patchCase(code, (c) => ({ ...c, work, record: { ...c.record, workUpdatedAt: at, workUpdatedBy: author } }));
  }

  async setStatus(code: string, status: CaseStatusValue, message: string | undefined, author: string): Promise<void> {
    if (!this.#state.keys.testimony) throw new SessionLockedError();
    const text = message?.trim() || undefined;
    await this.api.setStatus(code, status, text);
    const at = new Date().toISOString();
    this.#patchCase(code, (c) => ({
      ...c,
      record: {
        ...c.record,
        status,
        statusUpdatedAt: at,
        messages: text ? [...c.record.messages, { at, body: text, author }] : c.record.messages,
      },
    }));
  }

  /** Needs the identity key. Audited on the server. */
  async revealIdentity(code: string): Promise<RevealedIdentity> {
    const key = this.#state.keys.identity;
    if (!key) throw new Error('no_identity_key');
    const boxes = await this.api.identity(code);
    return {
      signature: ConsentSignaturePayloadSchema.parse(await openJson(key.jwk, boxes.consentSignature)),
      identity: boxes.identity ? IdentityPayloadSchema.parse(await openJson(key.jwk, boxes.identity)) : null,
    };
  }

  /** Fetches, decrypts and checks one evidence file. Audited on the server. */
  async openEvidence(item: EvidenceItem): Promise<OpenedEvidence> {
    const key = this.#state.keys.testimony;
    if (!key) throw new SessionLockedError();
    const bytes = await openBytes(key.jwk, item.cipher, await this.api.evidence(item.uploadId));
    return { blob: new Blob([bytes], { type: item.mimeType }), verified: (await sha256Hex(bytes)) === item.sha256 };
  }

  /** After a lock the list is empty, so a save or status change finishing late has nothing to patch. */
  #patchCase(code: string, patch: (c: OpenedCase) => OpenedCase): void {
    this.#commit({ cases: this.#state.cases.map((c) => (c.code === code ? patch(c) : c)) });
  }

  #commit(patch: Partial<SessionState>): void {
    this.#state = { ...this.#state, ...patch };
    for (const listener of this.#listeners) listener();
  }
}
