import { createRequire } from 'node:module';
import { dirname } from 'node:path';
import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv, type Plugin } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

/**
 * onnxruntime-web's `dist`, resolved through transformers.js so the runtime we serve always matches the version its
 * JavaScript expects. The dictation worker imports the plain WebAssembly build from here (`?url`), so it is served
 * from our origin, never from a CDN.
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
 * Cloudflare Pages `_headers`: a strict CSP whose only third party is the dictation model (Hugging Face), plus the
 * configured API origin. The ONNX runtime is same-origin; `blob:` scripts are its factory, which transformers.js
 * keeps in Cache Storage and loads from a blob URL so dictation works offline.
 */
const securityHeaders = (apiUrl: string | undefined): Plugin => ({
  name: 'legalpuente:security-headers',
  apply: 'build',
  generateBundle() {
    const api = apiUrl && apiUrl !== '/' ? new URL(apiUrl).origin : '';
    const csp = [
      "default-src 'self'",
      "script-src 'self' 'wasm-unsafe-eval' blob:",
      "worker-src 'self' blob:",
      `connect-src 'self' ${api} https://huggingface.co https://*.huggingface.co https://*.hf.co`,
      "img-src 'self' data: blob:",
      "style-src 'self'",
      "style-src-attr 'unsafe-inline'",
      "font-src 'self'",
      "frame-ancestors 'none'",
      "base-uri 'none'",
      "form-action 'none'",
    ].join('; ');
    const headers = [
      '/*',
      `  Content-Security-Policy: ${csp.replace(/\s+/g, ' ')}`,
      '  Referrer-Policy: no-referrer',
      '  X-Content-Type-Options: nosniff',
      '  Permissions-Policy: microphone=(self), camera=(self), geolocation=(), interest-cohort=()',
      '  Strict-Transport-Security: max-age=31536000; includeSubDomains',
      '',
    ].join('\n');
    this.emitFile({ type: 'asset', fileName: '_headers', source: headers });
  },
});

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd());
  return {
    plugins: [
      react(),
      securityHeaders(env.VITE_API_URL),
      VitePWA({
        registerType: 'autoUpdate',
        includeAssets: ['favicon.svg', 'favicon.ico', 'apple-touch-icon.png'],
        manifest: {
          name: 'LegalPuente',
          short_name: 'LegalPuente',
          description: 'Documente lo que le pasó, de forma segura y confidencial.',
          lang: 'es',
          dir: 'ltr',
          start_url: '/',
          scope: '/',
          display: 'standalone',
          orientation: 'portrait',
          background_color: '#1C2A5A',
          theme_color: '#1C2A5A',
          icons: [
            { src: 'pwa-192.png', sizes: '192x192', type: 'image/png' },
            { src: 'pwa-512.png', sizes: '512x512', type: 'image/png' },
            { src: 'pwa-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
          ],
        },
        workbox: {
          globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
          // The dictation model and the runtime's .wasm are cached by transformers.js on first use, not precached.
          globIgnores: ['**/*.wasm'],
          maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
          navigateFallback: '/index.html',
          // Published batch-signing public keys (docs/admin.md) must open as JSON, never as the app shell.
          navigateFallbackDenylist: [/^\/keys\//],
        },
      }),
    ],
    resolve: { alias: { 'onnxruntime-web-dist': ortDist } },
    worker: { format: 'es', plugins: () => [keepOnlyPlainOrt()] },
    optimizeDeps: { exclude: ['@huggingface/transformers'] },
    build: { target: 'es2022', sourcemap: false },
    // `pnpm dev`: the API runs in a local `wrangler pages dev` of this app (LP_API_PORT, default 8788).
    server: { proxy: { '/v1': `http://localhost:${process.env.LP_API_PORT ?? '8788'}` } },
  };
});
