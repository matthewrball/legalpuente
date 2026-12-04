// Main-thread side of Whisper dictation: captures the microphone as PCM, cuts it into windows of about 20 s at a
// quiet moment, and sends each window to ./worker.ts while the person keeps talking. At most a few windows wait in
// memory; if transcription falls too far behind, the rest of the take is left for staff to transcribe (the audio
// recording keeps everything). The PCM itself is never stored.
import type { DictationLanguage, WhisperModel, WorkerRequest, WorkerResponse } from './worker';

export type { WhisperModel } from './worker';

const TARGET_RATE = 16_000;
const WINDOW_SECONDS = 20;
/** Search the last seconds of a window for the quietest 100 ms to cut at, so words are not split. */
const CUT_SEARCH_SECONDS = 3;
/** Windows waiting for the worker; beyond this the take is marked for staff transcription. ~4 min of audio. */
const MAX_BACKLOG = 12;
/** Whisper invents text on silence ("Subtítulos realizados por…"). */
const SILENCE_PEAK = 0.02;
const HALLUCINATION = /amara\.org|subt[ií]tulos (realizados|por)|gracias por ver/i;
/** Free the model's memory after this long without dictation. */
const IDLE_TERMINATE_MS = 60_000;
const CACHE_NAME = 'transformers-cache'; // transformers.js `env.cacheKey` default

// ---------------------------------------------------------------------------
// Shared worker: one per page, so the model loads once; terminated when idle.

let worker: Worker | null = null;
let loadedModel: WhisperModel | null = null;
let modelLoad: Promise<void> | null = null;
let settleLoad: { resolve: () => void; reject: (err: Error) => void } | null = null;
const pending = new Map<number, { resolve: (text: string) => void; reject: (err: Error) => void }>();
const progressListeners = new Set<(fraction: number) => void>();
let nextRequestId = 1;
let activeStreams = 0;
/** Loading failed in this page load (offline, quota, crash): record only until the next load. */
export let whisperUnusable = false;
let idleTimer: number | undefined;

function resetWorker(err: Error): void {
  worker?.terminate();
  worker = null;
  loadedModel = null;
  modelLoad = null;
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
          loadedModel = null;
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

function scheduleIdle(): void {
  window.clearTimeout(idleTimer);
  if (activeStreams > 0 || pending.size > 0) return;
  idleTimer = window.setTimeout(() => {
    if (activeStreams === 0 && pending.size === 0) resetWorker(new Error('idle'));
  }, IDLE_TERMINATE_MS);
}

function loadModel(model: WhisperModel): Promise<void> {
  if (loadedModel !== model) {
    if (worker) resetWorker(new Error('model changed'));
    loadedModel = model;
    const { promise, resolve, reject } = Promise.withResolvers<void>();
    settleLoad = { resolve, reject };
    modelLoad = promise;
    getWorker().postMessage({ type: 'load', model } satisfies WorkerRequest);
  }
  return modelLoad!;
}

function transcribe(audio: Float32Array<ArrayBuffer>, language: DictationLanguage): Promise<string> {
  const id = nextRequestId++;
  const { promise, resolve, reject } = Promise.withResolvers<string>();
  pending.set(id, { resolve, reject });
  getWorker().postMessage({ type: 'transcribe', id, audio, language } satisfies WorkerRequest, [audio.buffer]);
  return promise;
}

/** Whether the model files are already in the browser's Cache Storage (no download needed). */
export async function isWhisperCached(model: WhisperModel): Promise<boolean> {
  if (loadedModel === model) return true;
  if (typeof caches === 'undefined') return false;
  try {
    const urls = (await (await caches.open(CACHE_NAME)).keys())
      .map((request) => request.url)
      .filter((url) => url.includes(`/onnx-community/whisper-${model}/`));
    return urls.some((url) => url.includes('encoder_model')) && urls.some((url) => url.includes('decoder_model_merged'));
  } catch {
    return false;
  }
}

// ---------------------------------------------------------------------------
// Microphone capture as PCM

// Batches 128-frame render quanta into ~128 ms Float32 chunks (downmixed to mono) and posts them to the page.
const WORKLET_SOURCE = `
class PcmCapture extends AudioWorkletProcessor {
  constructor() {
    super();
    this.buffer = new Float32Array(2048);
    this.length = 0;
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
        this.port.postMessage(this.buffer, [this.buffer.buffer]);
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

function concat(chunks: readonly Float32Array[], length: number): Float32Array<ArrayBuffer> {
  const out = new Float32Array(length);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk.subarray(0, Math.min(chunk.length, length - offset)), offset);
    offset += chunk.length;
    if (offset >= length) break;
  }
  return out;
}

/** Index of the quietest 100 ms frame in the last seconds of `pcm`, as the place to cut. */
function quietCut(pcm: Float32Array, rate: number): number {
  const frame = Math.floor(rate / 10);
  const from = Math.max(0, pcm.length - CUT_SEARCH_SECONDS * rate);
  let best = pcm.length;
  let bestEnergy = Infinity;
  for (let start = from; start + frame <= pcm.length; start += frame) {
    let energy = 0;
    for (let i = start; i < start + frame; i++) energy += pcm[i]! * pcm[i]!;
    if (energy < bestEnergy) {
      bestEnergy = energy;
      best = start + Math.floor(frame / 2);
    }
  }
  return best;
}

async function toTargetRate(pcm: Float32Array<ArrayBuffer>, rate: number): Promise<Float32Array<ArrayBuffer>> {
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

export interface WhisperProgress {
  /** Windows waiting for or in transcription. */
  waiting: number;
  /** Part of the take was left for staff transcription (backlog full or a window failed). */
  incomplete: boolean;
}

/**
 * One take transcribed with Whisper while it is being recorded. `load()` first (downloads once), then `attach()`
 * the microphone stream; `finish()` transcribes what is left and resolves when every window is done.
 */
export class WhisperStream {
  private ctx: AudioContext | null = null;
  private node: AudioWorkletNode | null = null;
  private chunks: Float32Array[] = [];
  private length = 0;
  private paused = false;
  private closed = false;
  private disposed = false;
  private chain: Promise<void> = Promise.resolve();
  private waiting = 0;
  private incomplete = false;

  constructor(
    private readonly model: WhisperModel,
    private readonly language: DictationLanguage,
    private readonly onText: (text: string) => void,
    private readonly onProgress: (progress: WhisperProgress) => void,
  ) {
    activeStreams += 1;
    window.clearTimeout(idleTimer);
  }

  async load(onDownload: (fraction: number) => void): Promise<void> {
    progressListeners.add(onDownload);
    try {
      await loadModel(this.model);
      onDownload(1);
    } catch (err) {
      whisperUnusable = true;
      throw err;
    } finally {
      progressListeners.delete(onDownload);
    }
  }

  async attach(stream: MediaStream): Promise<void> {
    let ctx: AudioContext;
    try {
      ctx = new AudioContext({ sampleRate: TARGET_RATE });
    } catch {
      ctx = new AudioContext(); // refuses 16 kHz: capture at the native rate, resample each window
    }
    let source: MediaStreamAudioSourceNode;
    try {
      source = ctx.createMediaStreamSource(stream);
    } catch (err) {
      // Firefox cannot connect a mic to a context running at a different sample rate.
      if (ctx.sampleRate === TARGET_RATE) {
        void ctx.close();
        ctx = new AudioContext();
        source = ctx.createMediaStreamSource(stream);
      } else {
        throw err;
      }
    }
    this.ctx = ctx;
    workletUrl ??= URL.createObjectURL(new Blob([WORKLET_SOURCE], { type: 'text/javascript' }));
    await ctx.audioWorklet.addModule(workletUrl);
    const node = new AudioWorkletNode(ctx, 'pcm-capture');
    node.port.onmessage = (event: MessageEvent<Float32Array>) => this.push(event.data);
    source.connect(node);
    // Some engines only pull nodes that reach the destination; the node outputs silence.
    node.connect(ctx.destination);
    this.node = node;
    if (ctx.state === 'suspended') await ctx.resume();
  }

  private push(frames: Float32Array): void {
    if (this.paused || this.closed || !this.ctx) return;
    this.chunks.push(frames);
    this.length += frames.length;
    const rate = this.ctx.sampleRate;
    if (this.length >= WINDOW_SECONDS * rate) {
      const pcm = concat(this.chunks, this.length);
      const cut = quietCut(pcm, rate);
      this.chunks = cut < pcm.length ? [pcm.slice(cut)] : [];
      this.length = pcm.length - cut;
      this.enqueue(pcm.slice(0, cut), rate);
    }
  }

  private flushWindow(): void {
    if (!this.ctx || this.length === 0) return;
    const pcm = concat(this.chunks, this.length);
    this.chunks = [];
    this.length = 0;
    this.enqueue(pcm, this.ctx.sampleRate);
  }

  private report(): void {
    this.onProgress({ waiting: this.waiting, incomplete: this.incomplete });
  }

  private enqueue(pcm: Float32Array<ArrayBuffer>, rate: number): void {
    let peak = 0;
    for (const sample of pcm) peak = Math.max(peak, Math.abs(sample));
    if (pcm.length < rate / 2 || peak < SILENCE_PEAK) return;
    if (this.waiting >= MAX_BACKLOG) {
      this.incomplete = true;
      return this.report();
    }
    this.waiting += 1;
    this.report();
    this.chain = this.chain.then(async () => {
      try {
        const audio = await toTargetRate(pcm, rate);
        const text = (await transcribe(audio, this.language)).trim();
        // Punctuation-only output ("...") comes from noise, not speech.
        if (/[\p{L}\p{N}]/u.test(text) && !HALLUCINATION.test(text) && !this.closed) this.onText(text);
      } catch {
        this.incomplete = true;
      } finally {
        this.waiting -= 1;
        this.report();
      }
    });
  }

  pause(): void {
    this.flushWindow();
    this.paused = true;
  }

  resume(): void {
    this.paused = false;
  }

  private release(): void {
    this.node?.port.close();
    this.node?.disconnect();
    this.node = null;
    void this.ctx?.close();
    this.ctx = null;
  }

  /** Transcribe the rest; resolves with whether every window was transcribed. */
  async finish(): Promise<boolean> {
    this.flushWindow();
    this.release();
    await this.chain;
    this.dispose();
    return !this.incomplete;
  }

  abort(): void {
    this.closed = true;
    this.chunks = [];
    this.release();
    this.dispose();
  }

  private dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.closed = true;
    activeStreams = Math.max(0, activeStreams - 1);
    scheduleIdle();
  }
}
