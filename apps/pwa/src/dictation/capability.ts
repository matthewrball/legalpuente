// What this device can do for dictation, checked before every recording: which on-device transcription engine
// is usable, and whether memory and storage allow it. Nothing here ever sends audio or text anywhere.
import { isWhisperCached, whisperUnusable, type WhisperModel } from './whisper';
import { localSpeechLanguage } from './speech';

export type Engine =
  /** The browser's own speech recognition with `processLocally` (Chrome's on-device language packs). */
  | 'speech'
  /** Whisper running in a Web Worker on WebAssembly, fed in bounded windows. */
  | 'whisper'
  /** No safe on-device transcription: record only; staff transcribe later on their own computers. */
  | 'none';

export type NoEngineReason = 'unsupported' | 'low-memory' | 'low-storage' | 'offline';

export interface Capability {
  engine: Engine;
  /** BCP 47 tag for the on-device speech engine. */
  speechLang?: string;
  /** The on-device language pack must be installed first (one-time download by the browser). */
  speechInstall?: boolean;
  whisperModel?: WhisperModel;
  /** Megabytes Whisper must download first (0 when cached). */
  whisperDownloadMB?: number;
  /** Why there is no transcription engine. */
  reason?: NoEngineReason;
  /** The browser can record audio to keep. */
  canRecord: boolean;
  /** Free space this site may still use, in MB, when the browser reports it. */
  freeMB?: number;
}

/** Opus at 32 kbps: about 0.24 MB per minute. */
export const RECORDING_MB_PER_MINUTE = 0.24;
/** Below this, recording is refused: the chunks need somewhere to go. */
const MIN_FREE_FOR_RECORDING_MB = 20;
/** Whisper needs room for the model and the ONNX runtime in Cache Storage, with headroom. */
const MIN_FREE_FOR_WHISPER_MB = 400;
const WHISPER_SIZE_MB: Record<WhisperModel, number> = { tiny: 70, base: 105 };

const nav = (typeof navigator === 'undefined' ? {} : navigator) as Navigator & { deviceMemory?: number };

export const canCaptureAudio =
  typeof window !== 'undefined' && typeof navigator.mediaDevices?.getUserMedia === 'function';

export function recordingMimeType(): string | null {
  if (typeof MediaRecorder === 'undefined') return null;
  for (const type of ['audio/webm;codecs=opus', 'audio/mp4;codecs=mp4a.40.2', 'audio/mp4', 'audio/webm']) {
    if (MediaRecorder.isTypeSupported(type)) return type;
  }
  return null;
}

async function freeMB(): Promise<number | undefined> {
  try {
    const estimate = await navigator.storage?.estimate?.();
    if (!estimate?.quota) return undefined;
    return Math.floor((estimate.quota - (estimate.usage ?? 0)) / (1024 * 1024));
  } catch {
    return undefined;
  }
}

/**
 * Whisper is allowed only where it will not take the tab down. Phones (coarse pointer) must report at least 4 GB
 * of memory; Safari and Firefox do not report it, so phones there record only. Computers that do not report it
 * get the small model.
 */
function whisperModelFor(): WhisperModel | NoEngineReason {
  if (typeof Worker === 'undefined' || typeof AudioWorkletNode === 'undefined' || typeof WebAssembly === 'undefined') {
    return 'unsupported';
  }
  const phone = window.matchMedia('(pointer: coarse)').matches;
  const memory = nav.deviceMemory;
  if (memory === undefined) return phone ? 'low-memory' : 'tiny';
  if (memory < 4) return 'low-memory';
  return memory >= 8 && !phone ? 'base' : 'tiny';
}

export async function probeCapability(locale: 'es' | 'en'): Promise<Capability> {
  const free = await freeMB();
  const canRecord = canCaptureAudio && recordingMimeType() !== null && (free === undefined || free >= MIN_FREE_FOR_RECORDING_MB);
  const base = { canRecord, ...(free === undefined ? {} : { freeMB: free }) };

  const speech = await localSpeechLanguage(locale);
  if (speech) return { ...base, engine: 'speech', speechLang: speech.lang, speechInstall: speech.status !== 'available' };

  const model = whisperModelFor();
  if (model !== 'tiny' && model !== 'base') return { ...base, engine: 'none', reason: model };
  if (whisperUnusable) return { ...base, engine: 'none', reason: navigator.onLine ? 'unsupported' : 'offline' };
  const cached = await isWhisperCached(model);
  if (!cached) {
    if (free !== undefined && free < MIN_FREE_FOR_WHISPER_MB) return { ...base, engine: 'none', reason: 'low-storage' };
    if (!navigator.onLine) return { ...base, engine: 'none', reason: 'offline' };
  }
  return { ...base, engine: 'whisper', whisperModel: model, whisperDownloadMB: cached ? 0 : WHISPER_SIZE_MB[model] };
}
