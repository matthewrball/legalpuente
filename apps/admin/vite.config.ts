import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';

/**
 * Cloudflare Pages `_headers`. Decrypted testimony lives in this page, so nothing third-party may load:
 * scripts, styles and fonts are same-origin only. The one exception is the local drafting model on the staff
 * member's own machine (localhost), so case text never leaves it.
 */
const securityHeaders = (): Plugin => ({
  name: 'legalpuente:admin-security-headers',
  apply: 'build',
  generateBundle() {
    const csp = [
      "default-src 'self'",
      "script-src 'self'",
      "connect-src 'self' http://localhost:* http://127.0.0.1:* http://[::1]:*",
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
  // `pnpm api` serves the built portal plus functions/api on 8789 with a local D1 (LP_API_PORT to use another).
  server: { proxy: { '/api': `http://localhost:${process.env.LP_API_PORT ?? '8789'}` } },
  build: { target: 'es2022', sourcemap: false },
});
