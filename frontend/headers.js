// Xavfsizlik sarlavhalarining yagona manbasi: `vite preview` (e2e) ham, haqiqiy serverdagi Caddy ham shundan oladi
// (scripts/server-fayllari.mjs). Sababi: README, "Sarlavhalar".

/** O'quvchi kodi ishlaydigan worker alohida papkada: unga boshqa CSP beriladi. */
export const WORKER_PATH = '/python/';

export const SECURITY_HEADERS = {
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

/**
 * Worker faqat Python fayllarini yuklaydi: `/api` ga so'rov ham, boshqa skript ham brauzerning o'zida to'xtaydi.
 * @param {string} origin
 */
export const workerPolicy = origin =>
  `default-src 'none'; script-src 'wasm-unsafe-eval' ${origin}/pyodide/; connect-src ${origin}/pyodide/`;
