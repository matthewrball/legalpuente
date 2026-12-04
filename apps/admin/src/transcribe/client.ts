// Page side of staff transcription: decodes the decrypted recording, hands the PCM to ./worker.ts and reports its
// progress. One recording at a time; cancelling terminates the worker mid-window. The worker (and the model in its
// memory) is kept for a few minutes after a job so the next recording starts at once.
import { decodeToPcm } from './audio';
import type { TranscribeLanguage, WorkerRequest, WorkerResponse } from './worker';

export type { TranscribeLanguage } from './worker';

export type TranscribeProgress =
  | { stage: 'decoding' }
  /** Model download or load from the browser cache; `fraction` null until the size is known. */
  | { stage: 'loading'; fraction: number | null }
  | { stage: 'transcribing'; done: number; total: number; text: string };

export interface TranscribeResult {
  text: string;
  /** Whisper language code, when detected. */
  detected: string | null;
}

const IDLE_TERMINATE_MS = 3 * 60_000;

let worker: Worker | null = null;
let idleTimer: number | undefined;

// The recording being transcribed (its uploadId), so every other recording's button waits.
let active: string | null = null;
const listeners = new Set<() => void>();
const setActive = (id: string | null) => {
  active = id;
  for (const listener of listeners) listener();
};
export const activeTranscription = {
  subscribe(listener: () => void) {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
  get: () => active,
};

function dropWorker(): void {
  window.clearTimeout(idleTimer);
  worker?.terminate();
  worker = null;
}

/**
 * Transcribes one recording on this computer. Rejects with an AbortError when `signal` aborts, or with the worker's
 * error. Audio and text stay in this page and the worker.
 */
export async function transcribeRecording(
  id: string,
  blob: Blob,
  language: TranscribeLanguage,
  onProgress: (progress: TranscribeProgress) => void,
  signal: AbortSignal,
): Promise<TranscribeResult> {
  if (active) throw new Error('busy');
  setActive(id);
  try {
    onProgress({ stage: 'decoding' });
    const audio = await decodeToPcm(blob);
    signal.throwIfAborted();
    window.clearTimeout(idleTimer);
    const w = (worker ??= new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' }));
    onProgress({ stage: 'loading', fraction: null });
    const { promise, resolve, reject } = Promise.withResolvers<TranscribeResult>();
    const texts: string[] = [];
    let total = 0;
    let detected: string | null = null;
    w.onmessage = ({ data: msg }: MessageEvent<WorkerResponse>) => {
      switch (msg.type) {
        case 'loading':
          onProgress({ stage: 'loading', fraction: msg.total > 0 ? msg.loaded / msg.total : null });
          break;
        case 'started':
          total = msg.total;
          onProgress({ stage: 'transcribing', done: 0, total, text: '' });
          break;
        case 'language':
          detected = msg.language;
          break;
        case 'window':
          if (msg.text) texts.push(msg.text);
          onProgress({ stage: 'transcribing', done: msg.index + 1, total, text: texts.join(' ') });
          break;
        case 'done':
          resolve({ text: texts.join(' '), detected });
          break;
        case 'error':
          dropWorker();
          reject(new Error(msg.message));
          break;
      }
    };
    // Script failed to load or the tab ran out of memory: start fresh next time.
    w.onerror = (event) => {
      event.preventDefault();
      dropWorker();
      reject(new Error(event.message || 'transcription worker crashed'));
    };
    const abort = () => {
      dropWorker();
      reject(signal.reason);
    };
    signal.addEventListener('abort', abort, { once: true });
    w.postMessage({ type: 'transcribe', audio, language } satisfies WorkerRequest, [audio.buffer]);
    try {
      return await promise;
    } finally {
      signal.removeEventListener('abort', abort);
      if (worker) idleTimer = window.setTimeout(dropWorker, IDLE_TERMINATE_MS);
    }
  } finally {
    setActive(null);
  }
}
