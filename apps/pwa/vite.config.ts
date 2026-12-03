import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv, type Plugin } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

/**
 * onnxruntime-web ships a 26 MB .wasm that transformers.js never loads from our origin (it fetches the
 * runtime from jsDelivr). Cloudflare Pages rejects files over 25 MiB, so drop it from the output.
 */
const dropOnnxWasm = (): Plugin => ({
  name: 'legalpuente:drop-onnx-wasm',
  generateBundle(_, bundle) {
    for (const file of Object.keys(bundle)) if (file.endsWith('.wasm')) delete bundle[file];
  },
});

/**
 * Cloudflare Pages `_headers`: a strict CSP whose only third parties are the dictation model (Hugging Face)
 * and the ONNX runtime (jsDelivr), plus the configured API origin.
 */
const securityHeaders = (apiUrl: string | undefined): Plugin => ({
  name: 'legalpuente:security-headers',
  apply: 'build',
  generateBundle() {
    const api = apiUrl && apiUrl !== '/' ? new URL(apiUrl).origin : '';
    const csp = [
      "default-src 'self'",
      "script-src 'self' 'wasm-unsafe-eval' blob: https://cdn.jsdelivr.net",
      "worker-src 'self' blob:",
      `connect-src 'self' ${api} https://huggingface.co https://*.huggingface.co https://*.hf.co https://cdn.jsdelivr.net`,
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
      dropOnnxWasm(),
      securityHeaders(env.VITE_API_URL),
      VitePWA({
        registerType: 'autoUpdate',
        includeAssets: ['favicon.svg', 'apple-touch-icon.png'],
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
          // The dictation model and ONNX runtime are cached by transformers.js on first use, not precached.
          globIgnores: ['**/*.wasm'],
          maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
          navigateFallback: '/index.html',
        },
      }),
    ],
    worker: { format: 'es', plugins: () => [dropOnnxWasm()] },
    optimizeDeps: { exclude: ['@huggingface/transformers'] },
    build: { target: 'es2022', sourcemap: false },
  };
});
