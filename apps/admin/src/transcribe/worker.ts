// Staff-side transcription of a person's voice recording with Whisper (transformers.js, ONNX Runtime on WebAssembly),
// entirely in this browser. The page sends the decoded 16 kHz PCM; the worker cuts it into windows of at most 28 s,
// transcribes them one by one and reports each, so a long recording shows progress and can be cancelled (the page
// terminates the worker). The only network traffic is the one-time download of the model weights from Hugging Face;
// the ONNX runtime is served from our own origin. Audio and text are never stored or sent from here.
import {
  env,
  pipeline,
  Tensor,
  type AutomaticSpeechRecognitionPipeline,
  type ProgressInfo,
} from '@huggingface/transformers';
import ortFactoryUrl from 'onnxruntime-web-dist/ort-wasm-simd-threaded.mjs?url';
import ortWasmUrl from 'onnxruntime-web-dist/ort-wasm-simd-threaded.wasm?url';
import { cleanWindowText, isSilent, splitWindows } from './audio';

/** Multilingual Whisper small, 8-bit weights (~250 MB, downloaded once and kept in Cache Storage). */
export const WHISPER_MODEL = 'onnx-community/whisper-small';

/** `auto`: detected from the first window with speech. */
export type TranscribeLanguage = 'es' | 'auto';

export type WorkerRequest = { type: 'transcribe'; audio: Float32Array<ArrayBuffer>; language: TranscribeLanguage };

export type WorkerResponse =
  | { type: 'loading'; loaded: number; total: number }
  | { type: 'started'; total: number }
  | { type: 'language'; language: string }
  | { type: 'window'; index: number; text: string }
  | { type: 'done' }
  | { type: 'error'; message: string };

env.allowLocalModels = false;
env.useBrowserCache = true;
// The portal's CSP has no `blob:` in script-src, so the runtime's JavaScript factory is imported from its own URL
// rather than from a cached blob.
env.useWasmCache = false;
// The plain WebAssembly build, bundled by Vite (vite.config.ts), instead of transformers.js' jsDelivr default.
env.backends.onnx.wasm!.wasmPaths = { mjs: new URL(ortFactoryUrl, self.location.href).href, wasm: new URL(ortWasmUrl, self.location.href).href };

let transcriber: Promise<AutomaticSpeechRecognitionPipeline> | null = null;

const post = (message: WorkerResponse) => self.postMessage(message);

function load(): Promise<AutomaticSpeechRecognitionPipeline> {
  transcriber ??= pipeline('automatic-speech-recognition', WHISPER_MODEL, {
    device: 'wasm',
    dtype: { encoder_model: 'q8', decoder_model_merged: 'q8' },
    progress_callback: (info: ProgressInfo) => {
      if (info.status === 'progress_total') post({ type: 'loading', loaded: info.loaded, total: info.total });
    },
  }) as Promise<AutomaticSpeechRecognitionPipeline>;
  transcriber.catch(() => {
    transcriber = null;
  });
  return transcriber;
}

/**
 * transformers.js does not detect the language (it falls back to English), so this does what Whisper does: one
 * decoder step after <|startoftranscript|> and the most likely language token.
 */
async function detectLanguage(asr: AutomaticSpeechRecognitionPipeline, audio: Float32Array): Promise<string> {
  // Whisper's generation config carries these; transformers.js' GenerationConfig type does not declare them.
  const config = asr.model.generation_config as unknown as { decoder_start_token_id: number; lang_to_id: Record<string, number> };
  const { input_features } = await asr.processor(audio);
  const decoder_input_ids = new Tensor('int64', BigInt64Array.from([BigInt(config.decoder_start_token_id)]), [1, 1]);
  const { logits } = (await asr.model({ input_features, decoder_input_ids })) as { logits: Tensor };
  const scores = logits.data as Float32Array;
  let best = 'es';
  let bestScore = -Infinity;
  for (const [token, id] of Object.entries(config.lang_to_id)) {
    if (scores[id]! > bestScore) {
      bestScore = scores[id]!;
      best = token.slice(2, -2);
    }
  }
  return best;
}

self.onmessage = async (event: MessageEvent<WorkerRequest>) => {
  const { audio, language } = event.data;
  try {
    const asr = await load();
    const windows = splitWindows(audio);
    post({ type: 'started', total: windows.length });
    let lang: string | null = language === 'auto' ? null : language;
    for (const [index, [start, end]] of windows.entries()) {
      const window = audio.subarray(start, end);
      let text = '';
      if (!isSilent(window)) {
        if (!lang) {
          lang = await detectLanguage(asr, window);
          post({ type: 'language', language: lang });
        }
        const output = await asr(window, { language: lang, task: 'transcribe' });
        text = cleanWindowText(Array.isArray(output) ? output.map((o) => o.text).join(' ') : output.text);
      }
      post({ type: 'window', index, text });
    }
    post({ type: 'done' });
  } catch (err) {
    post({ type: 'error', message: err instanceof Error ? err.message : String(err) });
  }
};
