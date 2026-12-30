// Alohida sinov muhiti: baza, Redis, backend va yig'ilgan frontend. Testlardan keyin faqat o'zi yoqqanini o'chiradi.
//   npm run e2e [-- playwright argumentlari]
//   npm run e2e -- --real-judge   javoblarni haqiqiy tekshiruvchi baholaydi: "qabul" testi (yoki berilgan argumentlar)
//   npm run stack   muhitni yoqib turadi (Ctrl+C gacha), testlar ishlamaydi
import { spawn, spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, openSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '..');
const BACKEND = resolve(ROOT, '../backend');
const CACHE = join(ROOT, 'node_modules/.cache/kodoyini-e2e');
const JAR = join(CACHE, 'backend.jar');
const LOG = join(CACHE, 'backend.log');
const WEB = 'http://localhost:14173';
const API = 'http://127.0.0.1:18080';
const COMPOSE = ['compose', '-p', 'kodoyini-e2e', '-f', join(HERE, 'compose.yml')];
/** Haqiqiy tekshiruvchi: "latest" image'lar ishlab turgan loyihaniki, shuning uchun nomlari boshqa. */
const JUDGE = { file: join(CACHE, 'judge.json'), sandbox: 'kodoyini-e2e-sandbox:latest', worker: 'kodoyini-e2e-judge:latest' };

const args = process.argv.slice(2).filter(arg => arg !== '--real-judge');
const realJudge = process.argv.includes('--real-judge');
if (realJudge && !args.length) args.push('muharrir.spec', '-g', 'qabul');
const stackOnly = args[0] === '--stack';
const secret = () => randomBytes(32).toString('hex');
const secrets = { POSTGRES_PASSWORD: secret(), REDIS_PASSWORD: secret(), JUDGE_REDIS_PASSWORD: secret() };
const children = [];
let composeStarted = false;
let stopping = null;

const say = text => console.log(`[e2e] ${text}`);

function run(command, commandArgs, options = {}) {
  const result = spawnSync(command, commandArgs, { stdio: 'inherit', ...options });
  if (result.status !== 0) throw new Error(`${command} ${commandArgs.join(' ')}: xato (${result.status ?? result.signal})`);
}

/** Uzoq ishlaydigan jarayon. Alohida guruhda: Ctrl+C ni biz tartib bilan uzatamiz. */
function start(command, commandArgs, options) {
  const child = spawn(command, commandArgs, { detached: true, ...options });
  children.push(child);
  return child;
}

function portFree(port) {
  return new Promise(done => {
    const server = createServer();
    server.once('error', () => done(false));
    server.listen(port, '127.0.0.1', () => server.close(() => done(true)));
  });
}

function newest(path) {
  const stat = statSync(path);
  return stat.isDirectory() ? Math.max(0, ...readdirSync(path).map(n => newest(join(path, n)))) : stat.mtimeMs;
}

function buildBackend() {
  const sources = Math.max(newest(join(BACKEND, 'src/main')), newest(join(BACKEND, 'pom.xml')));
  if (existsSync(JAR) && statSync(JAR).mtimeMs > sources) return;
  say('backend yig\'ilmoqda');
  run('./mvnw', ['-q', 'package', '-DskipTests'], { cwd: BACKEND });
  copyFileSync(join(BACKEND, 'target/kod-oyini.jar'), JAR);
}

/** Asosiy compose fayllaridagi sozlama, .env o'qilmaydi. Navbat huquqlari va worker cheklovlari ham shu yerda sinaladi. */
function configOf(name, env) {
  const result = spawnSync('docker', ['compose', '--env-file', '/dev/null', '-f', resolve(ROOT, '..', name), 'config', '--format', 'json'],
    { env: { PATH: process.env.PATH, HOME: process.env.HOME, ...env }, encoding: 'utf8' });
  if (result.status !== 0) throw new Error(`${name}: ${result.stderr}`);
  return JSON.parse(result.stdout).services;
}

function addJudge() {
  say('tekshiruvchi yig\'ilmoqda');
  const source = resolve(ROOT, '../judge');
  for (const target of ['sandbox', 'worker']) run('docker', ['build', '-q', '--target', target, '-t', JUDGE[target], source]);
  const { redis } = configOf('docker-compose.yml', { ...secrets, JWT_SECRET: 'x', ALLOWED_ORIGINS: 'x', PUBLIC_URL: 'x' });
  const { worker } = configOf('docker-compose.judge.yml', {
    ...secrets, JUDGE_NAME: 'kodoyini-e2e', JUDGE_REDIS_HOST: 'redis', JUDGE_CONCURRENCY: '4', DOCKER_GID: String(statSync('/var/run/docker.sock').gid),
  });
  const { build: _build, depends_on: _depends, networks: _networks, ...settings } = worker;
  writeFileSync(JUDGE.file, JSON.stringify({
    services: {
      redis: { command: redis.command },
      worker: {
        ...settings, image: JUDGE.worker, pull_policy: 'never', restart: 'no', depends_on: { redis: { condition: 'service_healthy' } },
        environment: { ...worker.environment, JUDGE_SANDBOX_IMAGE: JUDGE.sandbox },
      },
    },
  }), { mode: 0o600 });
  COMPOSE.push('-f', JUDGE.file);
}

async function waitForJudge() {
  for (const end = Date.now() + 60_000; Date.now() < end;) {
    const { stdout, stderr } = spawnSync('docker', [...COMPOSE, 'logs', 'worker'], { env: { ...process.env, ...secrets }, encoding: 'utf8' });
    if (`${stdout}${stderr}`.includes('Tayyor')) return;
    await new Promise(r => setTimeout(r, 500));
  }
  throw new Error('tekshiruvchi 60 soniyada tayyor bo\'lmadi');
}

async function waitFor(name, url, child, seconds = 90) {
  for (const end = Date.now() + seconds * 1000; Date.now() < end;) {
    if (child.exitCode !== null) throw new Error(`${name} o'chib qoldi, jurnal: ${LOG}`);
    try {
      if ((await fetch(url, { signal: AbortSignal.timeout(2000) })).ok) return;
    } catch { /* hali tayyor emas */ }
    await new Promise(r => setTimeout(r, 300));
  }
  throw new Error(`${name} ${seconds} soniyada ko'tarilmadi`);
}

function stop() {
  stopping ??= (async () => {
    for (const child of children.reverse()) {
      if (child.exitCode !== null || child.signalCode !== null) continue;
      const gone = new Promise(r => child.once('exit', r));
      const force = setTimeout(() => process.kill(-child.pid, 'SIGKILL'), 10_000);
      process.kill(-child.pid, 'SIGTERM');
      await gone;
      clearTimeout(force);
    }
    if (composeStarted) {
      // Worker boshlagan ishini tugatib, o'z konteynerlarini o'chirishi kerak.
      spawnSync('docker', [...COMPOSE, 'down', '-v', '--timeout', realJudge ? '40' : '2'], { stdio: 'ignore', env: { ...process.env, ...secrets } });
    }
    if (realJudge) {
      spawnSync('docker', ['image', 'rm', '-f', JUDGE.sandbox, JUDGE.worker], { stdio: 'ignore' });
      rmSync(JUDGE.file, { force: true });
    }
    say('muhit o\'chirildi');
  })();
  return stopping;
}

for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) {
  process.on(signal, () => stop().then(() => process.exit(130)));
}

let status = 1;
try {
  for (const port of [15432, 16379, 18080, 14173]) {
    if (!(await portFree(port))) throw new Error(`${port}-port band. Boshqa e2e ishlayotgan bo'lsa, tugashini kuting.`);
  }
  mkdirSync(CACHE, { recursive: true });
  buildBackend();
  if (!stackOnly) {
    say('frontend yig\'ilmoqda');
    run('npm', ['run', '--silent', 'build'], { cwd: ROOT });
  }

  if (realJudge) addJudge();
  say(realJudge ? 'baza, Redis va tekshiruvchi' : 'baza va Redis');
  composeStarted = true;
  run('docker', [...COMPOSE, 'up', '-d', '--wait', '--quiet-pull'], { env: { ...process.env, ...secrets } });

  if (realJudge) await waitForJudge();

  say('backend');
  const log = openSync(LOG, 'w');
  const backend = start('java', ['-jar', JAR], {
    // CACHE ichida: loyihaning .env fayli (../.env) o'qilmaydi
    cwd: CACHE,
    stdio: ['ignore', log, log],
    env: {
      PATH: process.env.PATH, HOME: process.env.HOME, JAVA_HOME: process.env.JAVA_HOME ?? '',
      SPRING_PROFILES_ACTIVE: 'dev', PORT: '18080', APP_JUDGE: realJudge ? 'redis' : 'fake',
      DB_HOST: '127.0.0.1', DB_PORT: '15432', POSTGRES_DB: 'kodoyini', POSTGRES_USER: 'kodoyini',
      REDIS_HOST: '127.0.0.1', REDIS_PORT: '16379', ...secrets, JWT_SECRET: secret(),
      ALLOWED_ORIGINS: `${WEB},http://localhost:5173`, PUBLIC_URL: WEB, TRUST_PROXY: 'false',
      SMTP_HOST: '', SMTP_USERNAME: '', SMTP_PASSWORD: '', MAIL_FROM: '',
    },
  });
  await waitFor('backend', `${API}/actuator/health`, backend);

  if (stackOnly) {
    say(`tayyor: ${API}. Frontend: BACKEND_URL=${API} npm run dev. To'xtatish: Ctrl+C`);
    await new Promise(r => backend.once('exit', r));
  } else {
    say('frontend');
    const web = start('node', [join(ROOT, 'node_modules/vite/bin/vite.js'), 'preview', '--port', '14173', '--strictPort'], {
      cwd: ROOT, stdio: ['ignore', 'ignore', 'inherit'], env: { ...process.env, BACKEND_URL: API },
    });
    await waitFor('frontend', WEB, web, 20);
    const tests = start('node', [join(ROOT, 'node_modules/@playwright/test/cli.js'), 'test', ...args], {
      cwd: ROOT, stdio: 'inherit', env: { ...process.env, E2E_URL: WEB, E2E_BACKEND_LOG: LOG, E2E_REAL_JUDGE: realJudge ? '1' : '' },
    });
    status = await new Promise(r => tests.once('exit', code => r(code ?? 1)));
  }
} catch (error) {
  console.error(`[e2e] ${error.message}`);
} finally {
  await stop();
}
process.exit(status);
