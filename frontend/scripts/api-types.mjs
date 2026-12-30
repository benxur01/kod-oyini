// Ishlab turgan dev backend'dan OpenAPI ni olib, TypeScript turlarini yasaydi: npm run stack, keyin npm run api
import { spawnSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const backend = process.env.BACKEND_URL ?? 'http://127.0.0.1:18080';
const file = name => fileURLToPath(new URL(`../${name}`, import.meta.url));

const response = await fetch(`${backend}/v3/api-docs`);
if (!response.ok) throw new Error(`${backend}/v3/api-docs: ${response.status}. Backend dev profilida bo'lsin.`);
const api = await response.json();
delete api.servers; // manzil muhitga bog'liq, turlarga kerak emas
writeFileSync(file('openapi/openapi.json'), `${JSON.stringify(api, null, 2)}\n`);

// openapi-typescript hali TypeScript 7 bilan ishlamaydi, shuning uchun loyihaga o'rnatilmaydi
const { status } = spawnSync('npx', ['--yes', '-p', 'openapi-typescript@7.13.0', '-p', 'typescript@5.9.3',
  'openapi-typescript', file('openapi/openapi.json'), '-o', file('src/api/schema.d.ts'),
  '--default-non-nullable', 'false'], { stdio: 'inherit' });
process.exit(status ?? 1);
