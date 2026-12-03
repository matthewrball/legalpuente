// Private dictation: the microphone is captured as 16 kHz mono PCM in memory,
// transcribed on-device by ./worker.ts, then dropped. Audio is never persisted
// (no IndexedDB, no Cache Storage) and never sent over the network.
import { useCallback, useEffect, useRef, useState } from 'react';
import type { DictationLanguage, WorkerRequest, WorkerResponse } from './worker';

export type DictationStatus = 'idle' | 'loading-model' | 'recording' | 'transcribing';

export interface DictationError {
  /** Stable code for localized UI copy; `message` is the raw technical detail. */
  code: 'mic-denied' | 'mic-unavailable' | 'model-load-failed' | 'audio-failed' | 'transcription-failed';
  message: string;
}

export interface UseDictationOptions {
  locale: DictationLanguage;
  onText: (text: string) => void;
}

export interface UseDictationResult {
  status: DictationStatus;
  start: () => Promise<void>;
  stop: () => Promise<void>;
  cancel: () => void;
  /** Model download progress, 0..1 (1 once the model is loaded). */
  downloadProgress: number;
  error: DictationError | null;
  supported: boolean;
}

const TARGET_RATE = 16_000;
const CACHE_NAME = 'transformers-cache'; // transformers.js `env.cacheKey` default
// Whisper invents text ("Subtítulos realizados por…") when fed silence or near-silence.
const MIN_SAMPLES = TARGET_RATE / 2;
const SILENCE_PEAK = 0.02;

const supported =
  typeof window !== 'undefined' &&
  typeof navigator.mediaDevices?.getUserMedia === 'function' &&
  typeof Worker !== 'undefined' &&
  typeof AudioWorkletNode !== 'undefined';

// ---------------------------------------------------------------------------
// Shared worker (one per page, so the model loads once)

let worker: Worker | null = null;
let modelLoad: Promise<void> | null = null;
let modelReady = false;
let settleLoad: { resolve: () => void; reject: (err: Error) => void } | null = null;
const pending = new Map<number, { resolve: (text: string) => void; reject: (err: Error) => void }>();
const progressListeners = new Set<(fraction: number) => void>();
let nextRequestId = 1;

function resetWorker(err: Error): void {
  worker?.terminate();
  worker = null;
  modelLoad = null;
  modelReady = false;
  settleLoad?.reject(err);
  settleLoad = null;
  for (const request of pending.values()) request.reject(err);
  pending.clear();
}

function getWorker(): Worker {
  if (worker) return worker;
  const w = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
  w.onmessage = (event: MessageEvent<WorkerResponse>) => {
    const msg = event.data;
    switch (msg.type) {
      case 'progress':
        if (msg.total > 0) for (const listener of progressListeners) listener(msg.loaded / msg.total);
        break;
      case 'ready':
        modelReady = true;
        settleLoad?.resolve();
        settleLoad = null;
        break;
      case 'result':
        pending.get(msg.id)?.resolve(msg.text);
        pending.delete(msg.id);
        break;
      case 'error':
        if (msg.id === undefined) {
          modelLoad = null;
          settleLoad?.reject(new Error(msg.message));
          settleLoad = null;
        } else {
          pending.get(msg.id)?.reject(new Error(msg.message));
          pending.delete(msg.id);
        }
        break;
    }
  };
  // Uncaught worker failure (script failed to load, out of memory): start fresh next time.
  w.onerror = (event) => {
    event.preventDefault();
    resetWorker(new Error(event.message || 'Dictation worker crashed'));
  };
  worker = w;
  return w;
}

function loadModel(): Promise<void> {
  modelLoad ??= new Promise<void>((resolve, reject) => {
    settleLoad = { resolve, reject };
    getWorker().postMessage({ type: 'load' } satisfies WorkerRequest);
  });
  return modelLoad;
}

function transcribe(audio: Float32Array<ArrayBuffer>, language: DictationLanguage): Promise<string> {
  const id = nextRequestId++;
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject });
    getWorker().postMessage({ type: 'transcribe', id, audio, language } satisfies WorkerRequest, [audio.buffer]);
  });
}

/**
 * Whether the speech model is already downloaded (in memory or in the browser's
 * Cache Storage). Use it to warn about the one-time download before first use.
 */
export async function isDictationModelCached(): Promise<boolean> {
  if (modelReady) return true;
  if (typeof caches === 'undefined') return false;
  const urls = (await (await caches.open(CACHE_NAME)).keys())
    .map((request) => request.url)
    .filter((url) => url.includes('/onnx-community/whisper-'));
  return urls.some((url) => url.includes('encoder_model')) && urls.some((url) => url.includes('decoder_model_merged'));
}

// ---------------------------------------------------------------------------
// Microphone capture

// Batches 128-frame render quanta into ~128 ms Float32 chunks (downmixed to mono)
// and posts them to the main thread. 'flush' returns the partial batch.
const WORKLET_SOURCE = `
class PcmCapture extends AudioWorkletProcessor {
  constructor() {
    super();
    this.buffer = new Float32Array(2048);
    this.length = 0;
    this.port.onmessage = () => {
      this.port.postMessage({ frames: this.buffer.slice(0, this.length), flushed: true });
      this.length = 0;
    };
  }
  process(inputs) {
    const channels = inputs[0];
    if (!channels || channels.length === 0) return true;
    const frames = channels[0].length;
    for (let i = 0; i < frames; i++) {
      let sum = 0;
      for (let c = 0; c < channels.length; c++) sum += channels[c][i];
      this.buffer[this.length++] = sum / channels.length;
      if (this.length === this.buffer.length) {
        this.port.postMessage({ frames: this.buffer, flushed: false }, [this.buffer.buffer]);
        this.buffer = new Float32Array(2048);
        this.length = 0;
      }
    }
    return true;
  }
}
registerProcessor('pcm-capture', PcmCapture);
`;

let workletUrl: string | null = null;

interface Recording {
  ctx: AudioContext;
  stream: MediaStream | null;
  node: AudioWorkletNode | null;
  chunks: Float32Array<ArrayBuffer>[];
  onFlushed: (() => void) | null;
  released: boolean;
}

function createContext(): AudioContext {
  try {
    return new AudioContext({ sampleRate: TARGET_RATE });
  } catch {
    return new AudioContext(); // refuses 16 kHz: record at the native rate, resample on stop
  }
}

async function connectMicrophone(rec: Recording, stream: MediaStream): Promise<void> {
  let source: MediaStreamAudioSourceNode;
  try {
    source = rec.ctx.createMediaStreamSource(stream);
  } catch (err) {
    // Firefox cannot connect a mic to a context running at a different sample rate.
    if (rec.ctx.sampleRate !== TARGET_RATE) throw err;
    void rec.ctx.close();
    rec.ctx = new AudioContext();
    source = rec.ctx.createMediaStreamSource(stream);
  }
  workletUrl ??= URL.createObjectURL(new Blob([WORKLET_SOURCE], { type: 'text/javascript' }));
  await rec.ctx.audioWorklet.addModule(workletUrl);
  const node = new AudioWorkletNode(rec.ctx, 'pcm-capture');
  node.port.onmessage = (event: MessageEvent<{ frames: Float32Array<ArrayBuffer>; flushed: boolean }>) => {
    if (event.data.frames.length > 0) rec.chunks.push(event.data.frames);
    if (event.data.flushed) rec.onFlushed?.();
  };
  source.connect(node);
  // Some engines only pull nodes that reach the destination; the node outputs silence.
  node.connect(rec.ctx.destination);
  rec.node = node;
  if (rec.ctx.state === 'suspended') await rec.ctx.resume();
}

function release(rec: Recording): void {
  if (rec.released) return;
  rec.released = true;
  for (const track of rec.stream?.getTracks() ?? []) {
    track.onended = null;
    track.stop();
  }
  rec.node?.port.close();
  rec.node?.disconnect();
  void rec.ctx.close();
}

function flush(rec: Recording): Promise<void> {
  const node = rec.node;
  if (!node) return Promise.resolve();
  return new Promise((resolve) => {
    // An interrupted context (iOS phone call, backgrounded tab) may never answer.
    const timer = setTimeout(resolve, 300);
    rec.onFlushed = () => {
      clearTimeout(timer);
      resolve();
    };
    node.port.postMessage('flush');
  });
}

async function toTargetRate(chunks: Float32Array[], rate: number): Promise<Float32Array<ArrayBuffer>> {
  const pcm = new Float32Array(chunks.reduce((total, chunk) => total + chunk.length, 0));
  let offset = 0;
  for (const chunk of chunks) {
    pcm.set(chunk, offset);
    offset += chunk.length;
  }
  if (rate === TARGET_RATE || pcm.length === 0) return pcm;
  const offline = new OfflineAudioContext(1, Math.ceil((pcm.length * TARGET_RATE) / rate), TARGET_RATE);
  const buffer = offline.createBuffer(1, pcm.length, rate);
  buffer.copyToChannel(pcm, 0);
  const source = offline.createBufferSource();
  source.buffer = buffer;
  source.connect(offline.destination);
  source.start();
  const rendered = await offline.startRendering();
  const out = new Float32Array(rendered.length);
  rendered.copyFromChannel(out, 0);
  return out;
}

function micError(err: unknown): DictationError {
  const name = err instanceof DOMException ? err.name : '';
  const message = err instanceof Error ? err.message : String(err);
  return name === 'NotAllowedError' || name === 'SecurityError'
    ? { code: 'mic-denied', message }
    : { code: 'mic-unavailable', message };
}

// ---------------------------------------------------------------------------

export function useDictation({ locale, onText }: UseDictationOptions): UseDictationResult {
  const [status, setStatus] = useState<DictationStatus>('idle');
  const [downloadProgress, setDownloadProgress] = useState(() => (modelReady ? 1 : 0));
  const [error, setError] = useState<DictationError | null>(null);

  const latest = useRef({ locale, onText });
  useEffect(() => {
    latest.current = { locale, onText };
  });

  // Synchronous mirror of `status` so rapid taps cannot double-start or double-stop.
  const phase = useRef<DictationStatus>('idle');
  const session = useRef<Recording | null>(null);
  // Bumped by cancel/unmount; async steps from an older generation discard their work.
  const generation = useRef(0);

  const setPhase = useCallback((next: DictationStatus) => {
    phase.current = next;
    setStatus(next);
  }, []);

  const fail = useCallback(
    (gen: number, rec: Recording, err: DictationError) => {
      release(rec);
      if (gen !== generation.current) return;
      session.current = null;
      setError(err);
      setPhase('idle');
    },
    [setPhase],
  );

  const stop = useCallback(async () => {
    const rec = session.current;
    if (phase.current !== 'recording' || !rec) return;
    const gen = generation.current;
    setPhase('transcribing');
    let audio: Float32Array<ArrayBuffer>;
    try {
      await flush(rec);
      release(rec);
      audio = await toTargetRate(rec.chunks, rec.ctx.sampleRate);
      rec.chunks = [];
    } catch (err) {
      fail(gen, rec, { code: 'audio-failed', message: err instanceof Error ? err.message : String(err) });
      return;
    }
    if (gen !== generation.current) return;
    session.current = null;
    let peak = 0;
    for (const sample of audio) peak = Math.max(peak, Math.abs(sample));
    if (audio.length < MIN_SAMPLES || peak < SILENCE_PEAK) {
      setPhase('idle');
      return;
    }
    try {
      const text = (await transcribe(audio, latest.current.locale)).trim();
      if (gen !== generation.current) return;
      if (text) latest.current.onText(text);
      setPhase('idle');
    } catch (err) {
      fail(gen, rec, { code: 'transcription-failed', message: err instanceof Error ? err.message : String(err) });
    }
  }, [fail, setPhase]);

  const start = useCallback(async () => {
    if (!supported || phase.current !== 'idle') return;
    const gen = ++generation.current;
    setError(null);
    // Created inside the user gesture so iOS Safari lets it run once the mic opens.
    const rec: Recording = {
      ctx: createContext(),
      stream: null,
      node: null,
      chunks: [],
      onFlushed: null,
      released: false,
    };
    session.current = rec;

    if (!modelReady) {
      setPhase('loading-model');
      const onProgress = (fraction: number) => setDownloadProgress(fraction);
      progressListeners.add(onProgress);
      try {
        await loadModel();
        setDownloadProgress(1);
      } catch (err) {
        fail(gen, rec, { code: 'model-load-failed', message: err instanceof Error ? err.message : String(err) });
        return;
      } finally {
        progressListeners.delete(onProgress);
      }
      if (gen !== generation.current) return release(rec);
    }

    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      });
    } catch (err) {
      fail(gen, rec, micError(err));
      return;
    }
    rec.stream = stream;
    if (gen !== generation.current) return release(rec);

    try {
      await connectMicrophone(rec, stream);
    } catch (err) {
      fail(gen, rec, { code: 'audio-failed', message: err instanceof Error ? err.message : String(err) });
      return;
    }
    if (gen !== generation.current) return release(rec);
    // Mic revoked or taken by another app: keep and transcribe what was said so far.
    for (const track of stream.getAudioTracks()) track.onended = () => void stop();
    setPhase('recording');
  }, [fail, setPhase, stop]);

  const cancel = useCallback(() => {
    generation.current++;
    const rec = session.current;
    if (rec) {
      release(rec);
      rec.chunks = [];
      session.current = null;
    }
    setPhase('idle');
  }, [setPhase]);

  // Release the microphone on unmount.
  useEffect(
    () => () => {
      generation.current++;
      if (session.current) release(session.current);
      session.current = null;
    },
    [],
  );

  return { status, start, stop, cancel, downloadProgress, error, supported };
}
