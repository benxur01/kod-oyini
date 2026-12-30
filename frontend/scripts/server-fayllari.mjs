// `vite build` dan keyin server uchun fayllar (Dockerfile): dist/ ichida oldindan siqilgan nusxalar va
// Caddy uchun sarlavhalar. Siqish shu yerda bir marta bajariladi: 30 telefon birdan kirsa ham server protsessori band bo'lmaydi.
//   node scripts/server-fayllari.mjs <sarlavhalar fayli>
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { extname, join } from 'node:path';
import { promisify } from 'node:util';
import { brotliCompress, constants, gzip } from 'node:zlib';
import { SECURITY_HEADERS, WORKER_PATH, workerPolicy } from '../headers.js';

const DIST = new URL('../dist', import.meta.url).pathname;
const TYPES = ['.html', '.js', '.mjs', '.css', '.json', '.svg', '.wasm', '.zip'];

const { 'Content-Security-Policy': pagePolicy, ...common } = SECURITY_HEADERS;
// Qo'shtirnoq yoki {...} Caddy uchun maxsus belgi: jimgina buzilgan sarlavhadan ko'ra yig'ish to'xtagani yaxshi.
for (const value of Object.values(SECURITY_HEADERS)) {
  if (/["{}\\\n]/.test(value)) throw new Error(`Caddy faylga yozib bo'lmaydigan belgi: ${value}`);
}
writeFileSync(process.argv[2], `# scripts/server-fayllari.mjs yasagan. Manba: frontend/headers.js
(sarlavhalar) {
	map {path} {csp} {
		~(?i)${WORKER_PATH} "${workerPolicy('https://{$DOMAIN}')}"
		default "${pagePolicy}"
	}
	# defer: backend qo'ygan sarlavha takrorlanmaydi, shu qiymat bilan almashadi
	header {
		defer
		Content-Security-Policy {csp}
${Object.entries(common).map(([name, value]) => `		${name} "${value}"\n`).join('')}		Strict-Transport-Security "max-age=31536000"
	}
}
`);

const brotli = promisify(brotliCompress);
const zip = promisify(gzip);
const files = readdirSync(DIST, { recursive: true }).filter(name => TYPES.includes(extname(name))).map(name => join(DIST, name));
await Promise.all(files.map(async file => {
  const source = readFileSync(file);
  const packed = {
    br: await brotli(source, { params: { [constants.BROTLI_PARAM_QUALITY]: 11, [constants.BROTLI_PARAM_SIZE_HINT]: source.length } }),
    gz: await zip(source, { level: 9 }),
  };
  for (const [suffix, content] of Object.entries(packed)) {
    if (content.length < source.length * 0.95) writeFileSync(`${file}.${suffix}`, content);
  }
}));
