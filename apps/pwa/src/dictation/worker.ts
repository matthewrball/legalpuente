// On-device speech-to-text with Whisper (transformers.js, ONNX Runtime on WebAssembly). Audio arrives as 16 kHz
// mono PCM windows of at most ~25 s, so memory stays bounded however long the person talks. Text goes back to
// the page; nothing is stored or sent. The only network traffic is the one-time model download (README); the
// runtime is served from our own origin.
import {
  env,
  pipeline,
  type AutomaticSpeechRecognitionPipeline,
  type ProgressInfo,
} from '@huggingface/transformers';
import ortFactoryUrl from 'onnxruntime-web-dist/ort-wasm-simd-threaded.mjs?url';
import ortWasmUrl from 'onnxruntime-web-dist/ort-wasm-simd-threaded.wasm?url';

export type DictationLanguage = 'es' | 'en';
export type WhisperModel = 'tiny' | 'base';

export type WorkerRequest =
  | { type: 'load'; model: WhisperModel }
  | { type: 'transcribe'; id: number; audio: Float32Array; language: DictationLanguage };

export type WorkerResponse =
  | { type: 'progress'; loaded: number; total: number }
  | { type: 'ready' }
  | { type: 'result'; id: number; text: string }
  | { type: 'error'; id?: number; message: string };

env.allowLocalModels = false;
env.useBrowserCache = true;
// The plain WebAssembly build, bundled by Vite (vite.config.ts), instead of transformers.js' jsDelivr default.
env.backends.onnx.wasm!.wasmPaths = { mjs: new URL(ortFactoryUrl, self.location.href).href, wasm: new URL(ortWasmUrl, self.location.href).href };

const WHISPER_LANGUAGE: Record<DictationLanguage, string> = { es: 'spanish', en: 'english' };

let transcriber: Promise<AutomaticSpeechRecognitionPipeline> | null = null;

function post(message: WorkerResponse): void {
  self.postMessage(message);
}

function load(model: WhisperModel): Promise<AutomaticSpeechRecognitionPipeline> {
  // WebAssembly with 8-bit weights only. WebGPU with fp16 (used before) needs far more memory on phones and is
  // the likeliest cause of the tab being killed mid-dictation.
  transcriber ??= pipeline('automatic-speech-recognition', `onnx-community/whisper-${model}`, {
    device: 'wasm',
    dtype: { encoder_model: 'q8', decoder_model_merged: 'q8' },
    progress_callback: (info: ProgressInfo) => {
      if (info.status === 'progress_total') post({ type: 'progress', loaded: info.loaded, total: info.total });
    },
  }) as Promise<AutomaticSpeechRecognitionPipeline>;
  // A failed load (offline, quota) must not poison later attempts.
  transcriber.catch(() => {
    transcriber = null;
  });
  return transcriber;
}

// Inference is serialized: the ONNX sessions are not safe to run concurrently.
let queue: Promise<void> = Promise.resolve();
let model: WhisperModel = 'tiny';

self.onmessage = (event: MessageEvent<WorkerRequest>) => {
  const msg = event.data;
  if (msg.type === 'load') {
    model = msg.model;
    load(model).then(
      () => post({ type: 'ready' }),
      (err: unknown) => post({ type: 'error', message: err instanceof Error ? err.message : String(err) }),
    );
    return;
  }
  const { id, audio, language } = msg;
  queue = queue.then(async () => {
    try {
      const asr = await load(model);
      const output = await asr(audio, { language: WHISPER_LANGUAGE[language], task: 'transcribe' });
      post({ type: 'result', id, text: Array.isArray(output) ? output.map((o) => o.text).join(' ') : output.text });
    } catch (err) {
      post({ type: 'error', id, message: err instanceof Error ? err.message : String(err) });
    }
  });
};
