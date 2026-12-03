// On-device speech-to-text. Audio arrives as 16 kHz mono PCM, is transcribed
// with Whisper through transformers.js, and is never stored or sent anywhere.
// The only network traffic is the one-time model/runtime download (see README.md).
import {
  env,
  pipeline,
  type AutomaticSpeechRecognitionPipeline,
  type DataType,
  type ProgressInfo,
} from '@huggingface/transformers';

export type DictationLanguage = 'es' | 'en';

export type WorkerRequest =
  | { type: 'load' }
  | { type: 'transcribe'; id: number; audio: Float32Array; language: DictationLanguage };

export type WorkerResponse =
  | { type: 'progress'; loaded: number; total: number }
  | { type: 'ready' }
  | { type: 'result'; id: number; text: string }
  | { type: 'error'; id?: number; message: string };

env.allowLocalModels = false;
env.useBrowserCache = true;

const WHISPER_LANGUAGE: Record<DictationLanguage, string> = { es: 'spanish', en: 'english' };

interface ModelChoice {
  model: string;
  device: 'webgpu' | 'wasm';
  dtype: Record<'encoder_model' | 'decoder_model_merged', DataType>;
}

// Minimal WebGPU surface; avoids depending on @webgpu/types.
interface GpuLike {
  requestAdapter(): Promise<{ features: { has(name: string): boolean } } | null>;
}

async function chooseModel(): Promise<ModelChoice> {
  const nav = navigator as Navigator & { gpu?: GpuLike; deviceMemory?: number };
  const adapter = await nav.gpu?.requestAdapter().catch(() => null);
  // WebGPU with half-precision shaders: whisper-base in fp16 (~140 MB). Whisper
  // runs in fp16 natively, so this keeps full accuracy at half the fp32 size.
  if (adapter?.features.has('shader-f16')) {
    return {
      model: 'onnx-community/whisper-base',
      device: 'webgpu',
      dtype: { encoder_model: 'fp16', decoder_model_merged: 'fp16' },
    };
  }
  // CPU (WASM): 8-bit weights. whisper-base ≈ 75 MB; on devices reporting < 4 GB
  // RAM fall back to whisper-tiny ≈ 40 MB (faster, noticeably less accurate).
  const lowMemory = nav.deviceMemory !== undefined && nav.deviceMemory < 4;
  return {
    model: lowMemory ? 'onnx-community/whisper-tiny' : 'onnx-community/whisper-base',
    device: 'wasm',
    dtype: { encoder_model: 'q8', decoder_model_merged: 'q8' },
  };
}

let transcriber: Promise<AutomaticSpeechRecognitionPipeline> | null = null;

function post(message: WorkerResponse): void {
  self.postMessage(message);
}

function load(): Promise<AutomaticSpeechRecognitionPipeline> {
  transcriber ??= (async () => {
    const { model, device, dtype } = await chooseModel();
    const asr = await pipeline('automatic-speech-recognition', model, {
      device,
      dtype,
      progress_callback: (info: ProgressInfo) => {
        if (info.status === 'progress_total') post({ type: 'progress', loaded: info.loaded, total: info.total });
      },
    });
    return asr as AutomaticSpeechRecognitionPipeline;
  })();
  // A failed load (offline, quota, OOM) must not poison later attempts.
  transcriber.catch(() => {
    transcriber = null;
  });
  return transcriber;
}

// Inference is serialized: the ONNX sessions are not safe to run concurrently.
let queue: Promise<void> = Promise.resolve();

self.onmessage = (event: MessageEvent<WorkerRequest>) => {
  const msg = event.data;
  if (msg.type === 'load') {
    load().then(
      () => post({ type: 'ready' }),
      (err: unknown) => post({ type: 'error', message: err instanceof Error ? err.message : String(err) }),
    );
    return;
  }
  const { id, audio, language } = msg;
  queue = queue.then(async () => {
    try {
      const asr = await load();
      const output = await asr(audio, {
        language: WHISPER_LANGUAGE[language],
        task: 'transcribe',
        chunk_length_s: 30,
        stride_length_s: 5,
      });
      post({ type: 'result', id, text: output.text });
    } catch (err) {
      post({ type: 'error', id, message: err instanceof Error ? err.message : String(err) });
    }
  });
};
