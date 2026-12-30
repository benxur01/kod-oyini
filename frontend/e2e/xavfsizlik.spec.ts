import { expect, Student, test, type Classroom, type Teacher } from './play.ts';

/** O'qituvchi kirgan brauzerning o'zida o'quvchi oynasi: cookie ikkalasiga ham umumiy. */
async function sharedBrowser(room: Classroom): Promise<[Teacher, Student]> {
  const teacher = await room.teacher();
  await teacher.createQuiz('Sinov', ['Birinchi klass']);
  await teacher.startGame('Sinov');
  const student = new Student(await teacher.page.context().newPage(), 'Sevara');
  await student.join(teacher.pin);
  await expect(student.page.getByText('Python tayyor')).toBeVisible({ timeout: 60_000 });
  await teacher.begin();
  await expect(student.editor).toBeVisible();
  return [teacher, student];
}

/** Topilgan har bir yo'l "OCHIQ" deb yoziladi. Kechikkan (async) urinishlar brauzerdagi so'rovlardan ko'rinadi. */
const ATTACK = `
import asyncio, js, pyodide_js
from pyodide.ffi import to_js
URL = "/api/auth/refresh"
POST = to_js({"method": "POST"}, dict_converter=js.Object.fromEntries)
def attempt(name, work):
    try:
        print(name, "OCHIQ", work())
    except BaseException:
        print(name, "yopiq")
def value(owner, name):
    found = js.Reflect.get(owner, name)
    if found is None:
        raise ValueError
    return "bor"
def xhr():
    x = js.XMLHttpRequest.new()
    x.open("POST", URL, False)
    x.send()
    return x.status, x.responseText[:40]
attempt("xhr", xhr)
attempt("fetch", lambda: js.fetch(URL, POST))
attempt("self.fetch", lambda: js.self.fetch(URL, POST))
owner = js.globalThis
for depth in range(6):
    if not owner:
        break
    for name in ("fetch", "XMLHttpRequest", "WebSocket", "WebTransport", "EventSource", "importScripts", "BroadcastChannel",
                 "indexedDB", "caches", "Worker", "SharedWorker", "FontFace"):
        attempt(f"{depth} {name}", lambda: value(owner, name))
    owner = js.Object.getPrototypeOf(owner)
for name in ("locks", "storage", "serviceWorker"):
    attempt(name, lambda: value(js.navigator, name))
    attempt("proto " + name, lambda: value(js.Object.getPrototypeOf(js.navigator), name))
attempt("eval", lambda: js.eval("fetch('/api/auth/refresh',{method:'POST'})"))
attempt("Function", lambda: js.Object.constructor("return fetch('/api/auth/refresh',{method:'POST'})")())
attempt("run_js", lambda: __import__("pyodide.code").code.run_js("fetch('/api/auth/refresh',{method:'POST'})"))
js.setTimeout("fetch('/api/auth/refresh',{method:'POST'})", 0)
def later(work):
    try:
        asyncio.ensure_future(work())
    except BaseException:
        pass
async def pyfetch():
    from pyodide.http import pyfetch
    await pyfetch(URL, method="POST")
async def package():
    await pyodide_js.loadPackage(js.location.origin + "/api/auth/paket-1.0-py3-none-any.whl")
later(pyfetch)
later(package)
print("TAMOM")
`.trim();

test("Python kodi o'qituvchining cookie si bilan serverga murojaat qila olmaydi", async ({ room }) => {
  // CSP to'xtatgan urinishlar va yopilgan tarmoqqa urilgan kechikkan ishlar konsolga yoziladi
  room.expected.push(/Content Security Policy/, /Tarmoq yopiq/, /python\/worker|pyodide/, /fetch/);
  const [teacher, student] = await sharedBrowser(room);
  const context = teacher.page.context();
  const cookie = async () => (await context.cookies()).find(item => item.name === 'refresh_token')?.value;
  const before = await cookie();
  expect(before).toBeTruthy();
  const requests: string[] = [];
  context.on('request', request => { if (/\/api\/auth\//.test(request.url())) requests.push(`${request.method()} ${request.url()}`); });

  await student.editor.fill(ATTACK);
  await student.press("Sinab ko'rish");
  const output = student.page.getByRole('region', { name: 'Sizning natijangiz' });
  await expect(output).toContainText('TAMOM', { timeout: 30_000 });
  const lines = (await output.innerText()).split('\n');
  expect(lines.filter(line => line.includes('OCHIQ'))).toEqual([]);
  expect(lines.filter(line => line.endsWith('yopiq')).length).toBeGreaterThan(30);
  await student.page.waitForTimeout(2_000); // kechikkan urinishlar uchun
  expect(requests).toEqual([]);
  expect(await cookie()).toBe(before);

  // Python shundan keyin ham ishlaydi
  await student.editor.fill(teacher.tasks[0]!.solution);
  await expect(student.lint).toContainText("Namuna testdan o'tdi", { timeout: 60_000 });
});

/** Ikkinchi to'siqning o'zi: worker ichida hech narsa o'chirilmagan bo'lsa ham brauzer CSP bo'yicha to'xtatadi. */
test("worker faylining CSP si API ga so'rovni brauzerning o'zida to'xtatadi", async ({ room }) => {
  room.expected.push(/Content Security Policy/, /worker/, /WebSocket/);
  const [, student] = await sharedBrowser(room);
  const { page } = student;
  const url = page.workers().map(worker => worker.url()).find(address => address.includes('/python/worker-'))!;
  const { origin } = new URL(url);
  const response = await page.request.get(url);
  expect(response.headers()['content-security-policy'])
    .toBe(`default-src 'none'; script-src 'wasm-unsafe-eval' ${origin}/pyodide/; connect-src ${origin}/pyodide/`);

  const probe = `
    const result = {};
    const attempt = async (name, work) => { try { await work(); result[name] = 'OCHIQ'; } catch { result[name] = 'yopiq'; } };
    await attempt('fetch', () => fetch('/api/auth/refresh', { method: 'POST' }));
    await attempt('xhr', () => { const x = new XMLHttpRequest(); x.open('POST', '/api/auth/refresh', false); x.send(); });
    await attempt('socket', () => new Promise((open, fail) => { const s = new WebSocket(location.origin.replace('http', 'ws') + '/ws'); s.onopen = open; s.onerror = fail; }));
    await attempt('import', () => import('/favicon.svg'));
    await attempt('eval', () => eval('1'));
    await attempt('python fayli', async () => { if (!(await fetch('/pyodide/' + PYODIDE + '/pyodide-lock.json')).ok) throw 0; });
    postMessage(result);`;
  const version = /\/pyodide\/([\d.]+)\//.exec(await response.text())![1]!;
  await page.route(url, route => route.fulfill({ response, body: probe.replace('PYODIDE', `'${version}'`) }));
  const result = await page.evaluate(address => new Promise(done => {
    new Worker(address, { type: 'module' }).onmessage = event => done(event.data);
  }), url);
  expect(result).toEqual({ fetch: 'yopiq', xhr: 'yopiq', socket: 'yopiq', import: 'yopiq', eval: 'yopiq', 'python fayli': 'OCHIQ' });
});
