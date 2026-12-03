# Private dictation

`useDictation({ locale, onText })` records the microphone as 16 kHz mono PCM (AudioContext + an inline AudioWorklet), keeps it only in memory, and sends it to `worker.ts`, a Web Worker that runs Whisper through transformers.js (`automatic-speech-recognition`, 30 s chunks with a 5 s stride, language forced to Spanish or English). The text goes to `onText` and the audio is dropped. One worker is shared by the whole page, so the model loads once.

**Model and first-use cost.** The model is picked when it first loads. With WebGPU and fp16 shaders: `onnx-community/whisper-base` in fp16 (~140 MB). Without WebGPU, on WASM: whisper-base with 8-bit weights (~75 MB), or `whisper-tiny` 8-bit (~40 MB) when the device reports less than 4 GB RAM. Tokenizer and config files add ~4 MB. The ONNX runtime WASM adds ~25 MB on every path, and `downloadProgress` does not count it. Before the first use, show a download warning: users are often on metered data. `isDictationModelCached()` tells you whether the download already happened.

**Caching.** transformers.js stores the model files and the runtime WASM in the browser's Cache Storage (`transformers-cache`, `env.useBrowserCache = true`), so later sessions work offline. Safari can evict that cache for sites that are not installed to the home screen.

**Network.** Only static files are downloaded: model files from the Hugging Face Hub (`huggingface.co`) and ONNX Runtime WASM from jsDelivr. To self-host, put the model repo folders on our own origin and set `env.remoteHost` (or set `env.allowLocalModels = true` and `env.localModelPath`). Then point `env.backends.onnx.wasm.wasmPaths` at our copy of the `onnxruntime-web` dist files. Set both in `worker.ts` before calling `pipeline()`. Cloudflare Pages caps files at 25 MiB, and the ORT `.wasm` is about 26 MB, so host it on R2 or similar.

**Privacy.** Audio never leaves the device. It is never written to IndexedDB, Cache Storage or disk, and it is never uploaded: no request carries audio or text. The microphone is released on stop, on cancel and on unmount. The Web Speech API is deliberately not used, because it streams audio to Google or Apple.
