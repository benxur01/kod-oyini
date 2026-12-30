import { createReadStream, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, extname, join } from 'node:path';
import react from '@vitejs/plugin-react';
import type { Plugin } from 'vite';
import { defineConfig } from 'vitest/config';

const BACKEND = process.env.BACKEND_URL ?? 'http://127.0.0.1:8080';

/** Brauzerga kerakli fayllargina: paketdagi konsol sahifasi va .map lar chiqmaydi. */
const PYODIDE_FILES = ['pyodide.mjs', 'pyodide.asm.mjs', 'pyodide.asm.wasm', 'python_stdlib.zip', 'pyodide-lock.json'];
const PYODIDE_DIR = dirname(createRequire(import.meta.url).resolve('pyodide/package.json'));
const PYODIDE_VERSION = (JSON.parse(readFileSync(join(PYODIDE_DIR, 'package.json'), 'utf8')) as { version: string }).version;
const PYODIDE_PATH = `/pyodide/${PYODIDE_VERSION}/`;
const TYPES: Record<string, string> = {
  '.mjs': 'text/javascript', '.wasm': 'application/wasm', '.json': 'application/json', '.zip': 'application/zip',
};

/** Python fayllarini o'z manzilimizdan beradi, CDN ga murojaat yo'q. Yo'lda versiya bor: abadiy keshlasa bo'ladi. */
function pyodide(): Plugin {
  return {
    name: 'kod-oyini:pyodide',
    generateBundle() {
      for (const name of PYODIDE_FILES) {
        this.emitFile({ type: 'asset', fileName: PYODIDE_PATH.slice(1) + name, source: readFileSync(join(PYODIDE_DIR, name)) });
      }
    },
    configureServer(server) {
      server.middlewares.use((request, response, next) => {
        const path = request.url?.split('?')[0] ?? '';
        const name = PYODIDE_FILES.find(n => path === PYODIDE_PATH + n);
        if (!name) return next();
        response.setHeader('Content-Type', TYPES[extname(name)] ?? 'application/octet-stream');
        createReadStream(join(PYODIDE_DIR, name)).pipe(response);
      });
    },
  };
}

/** O'quvchi kodi ishlaydigan worker alohida papkada: unga boshqa CSP beriladi. */
const WORKER_PATH = '/python/';

/** README dagi sarlavhalar bilan bir xil bo'lsin: haqiqiy serverda ham shular turadi. */
const SECURITY_HEADERS = {
  'Content-Security-Policy': [
    "default-src 'none'",
    "script-src 'self' 'wasm-unsafe-eval'",
    "worker-src 'self'",
    "connect-src 'self'",
    "style-src 'self' 'unsafe-inline'", // CodeMirror o'z uslublarini <style> bilan qo'shadi
    "font-src 'self'",
    "img-src 'self' data:",
    "base-uri 'none'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join('; '),
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
};

/** Worker faqat Python fayllarini yuklaydi: `/api` ga so'rov ham, boshqa skript ham brauzerning o'zida to'xtaydi. */
const workerPolicy = (origin: string) =>
  `default-src 'none'; script-src 'wasm-unsafe-eval' ${origin}/pyodide/; connect-src ${origin}/pyodide/`;

/** `preview.headers` hamma faylga bitta qiymat beradi, bu yerda esa CSP yo'lga bog'liq. */
function securityHeaders(): Plugin {
  return {
    name: 'kod-oyini:sarlavhalar',
    configurePreviewServer(server) {
      server.middlewares.use((request, response, next) => {
        for (const [name, value] of Object.entries(SECURITY_HEADERS)) response.setHeader(name, value);
        if (request.url?.startsWith(WORKER_PATH)) {
          response.setHeader('Content-Security-Policy', workerPolicy(`http://${request.headers.host}`));
        }
        next();
      });
    },
  };
}

const proxy = { '/api': BACKEND, '/ws': { target: BACKEND, ws: true } };

export default defineConfig({
  plugins: [react(), pyodide(), securityHeaders()],
  define: { __PYODIDE_URL__: JSON.stringify(PYODIDE_PATH) },
  server: { port: 5173, strictPort: true, proxy },
  preview: { port: 4173, proxy },
  worker: { format: 'es', rolldownOptions: { output: { entryFileNames: `${WORKER_PATH.slice(1)}[name]-[hash].js` } } },
  build: { target: ['chrome111', 'safari16.4', 'firefox115'], chunkSizeWarningLimit: 600 },
  test: { environment: 'jsdom', include: ['src/**/*.test.{ts,tsx}'], restoreMocks: true },
});
