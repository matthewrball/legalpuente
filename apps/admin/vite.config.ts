import { createRequire } from 'node:module';
import { dirname } from 'node:path';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';

/**
 * onnxruntime-web's `dist`, resolved through transformers.js so the runtime we serve always matches the version its
 * JavaScript expects. The transcription worker imports the plain WebAssembly build from here (`?url`), so it is
 * served from our origin, never from a CDN.
 */
const require = createRequire(import.meta.url);
const ortDist = dirname(createRequire(require.resolve('@huggingface/transformers')).resolve('onnxruntime-web/ort-wasm-simd-threaded.wasm'));

/**
 * Keeps only the runtime the worker loads (applied to the worker bundle, whose assets the page build then copies).
 * The ONNX Runtime bundle also references its WebGPU build (26 MB, over Cloudflare Pages' 25 MiB file limit), which
 * is never fetched because `wasmPaths` points at the plain build.
 */
const keepOnlyPlainOrt = (): Plugin => ({
  name: 'legalpuente:keep-only-plain-ort',
  generateBundle(_, bundle) {
    for (const [file, output] of Object.entries(bundle)) {
      if (file.endsWith('.wasm') && !(output.type === 'asset' && output.names.includes('ort-wasm-simd-threaded.wasm'))) delete bundle[file];
    }
  },
});

/**
 * Cloudflare Pages `_headers`. Decrypted testimony lives in this page, so nothing third-party may load:
 * scripts, styles and fonts are same-origin only. Two exceptions, neither of which ever receives case content:
 * the local drafting model on the staff member's own machine (localhost), and the Hugging Face hosts the
 * transcription worker downloads Whisper's weights from (the request carries only the model file name; audio and
 * text stay in the browser). `'wasm-unsafe-eval'` lets the same-origin ONNX Runtime compile WebAssembly, and
 * `worker-src` lets it start its worker threads.
 */
const securityHeaders = (): Plugin => ({
  name: 'legalpuente:admin-security-headers',
  apply: 'build',
  generateBundle() {
    const csp = [
      "default-src 'self'",
      "script-src 'self' 'wasm-unsafe-eval'",
      "worker-src 'self' blob:",
      "connect-src 'self' http://localhost:* http://127.0.0.1:* http://[::1]:* https://huggingface.co https://*.huggingface.co https://*.hf.co",
      "img-src 'self' blob: data:",
      "media-src blob:",
      "frame-src blob:",
      "object-src 'none'",
      "style-src 'self'",
      "style-src-attr 'unsafe-inline'",
      "font-src 'self'",
      "frame-ancestors 'none'",
      "base-uri 'none'",
      "form-action 'none'",
    ].join('; ');
    const headers = [
      '/*',
      `  Content-Security-Policy: ${csp}`,
      '  Referrer-Policy: no-referrer',
      '  X-Content-Type-Options: nosniff',
      '  X-Robots-Tag: noindex, nofollow',
      '  Cache-Control: no-store',
      '  Permissions-Policy: camera=(), microphone=(), geolocation=(), interest-cohort=()',
      '  Strict-Transport-Security: max-age=31536000; includeSubDomains',
      '',
    ].join('\n');
    this.emitFile({ type: 'asset', fileName: '_headers', source: headers });
  },
});

export default defineConfig({
  plugins: [react(), securityHeaders()],
  resolve: { alias: { 'onnxruntime-web-dist': ortDist } },
  // `pnpm api` serves the built portal plus functions/api on 8789 with a local D1 (LP_API_PORT to use another).
  server: { proxy: { '/api': `http://localhost:${process.env.LP_API_PORT ?? '8789'}` } },
  worker: { format: 'es', plugins: () => [keepOnlyPlainOrt()] },
  // Served as files (`?url`), not pre-bundled: discovering them mid-session would make the dev server reload the page.
  optimizeDeps: { exclude: ['@huggingface/transformers', 'onnxruntime-web-dist'] },
  build: { target: 'es2022', sourcemap: false },
});
