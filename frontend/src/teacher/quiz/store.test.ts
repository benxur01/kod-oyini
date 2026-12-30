import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError, NetworkError } from '../../api/http';
import type { CheckResult, Task, TaskInput } from '../../api/types';
import { safeStorage } from '../../lib/storage';
import { clearDrafts, draftsOf, hasDrafts } from './drafts';
import { isOutdated, QuizEditor, type Question, type TasksApi } from './store';

const input = (over: Partial<TaskInput> = {}): TaskInput => ({
  title: 'Bank', statement: 'Shart', starterCode: '', sampleCheck: 'print(1)', sampleOutput: '1', hiddenTests: [], solution: 'x = 1',
  timeLimitSeconds: 60, ...over,
});

/** Qoralamani bir yo'la to'ldirish */
const filled = (title = 'Bank') => ({ ...input({ title }), hiddenTests: [] });

/** Server: versiya, tartib va javobi yo'qoladigan so'rovlar. */
class FakeServer implements TasksApi {
  tasks: Task[] = [];
  readonly log: string[] = [];
  /** Keyingi so'rovlar shu xato bilan tugaydi */
  readonly failures: unknown[] = [];
  /** So'rov bajariladi, lekin javobi yetib kelmaydi */
  loseAnswers = 0;
  /** Bo'lsa, so'rovlar shu va'dani kutadi */
  gate: Promise<void> | null = null;
  private next = 1;

  constructor(...inputs: TaskInput[]) {
    this.tasks = inputs.map(each => this.make(each));
  }

  private make(each: TaskInput): Task {
    return { ...structuredClone(each), id: `t${this.next++}`, version: 0, position: 0 };
  }

  private async answer<T>(name: string, work: () => T): Promise<T> {
    this.log.push(name);
    await this.gate;
    const failure = this.failures.shift();
    if (failure) throw failure;
    const result = structuredClone(work());
    if (this.loseAnswers > 0) {
      this.loseAnswers--;
      throw new NetworkError();
    }
    return result;
  }

  private find(id: string): Task {
    const task = this.tasks.find(each => each.id === id);
    if (!task) throw new ApiError(404, 'NOT_FOUND', 'Topilmadi');
    return task;
  }

  load = async () => structuredClone({ id: 'q', title: 'Klass', updatedAt: '2026-12-29T09:32:00Z', tasks: this.tasks });
  create = (each: TaskInput) => this.answer(`create ${each.title}`, () => {
    const task = this.make(each);
    this.tasks.push(task);
    return task;
  });
  update = (id: string, version: number, each: TaskInput) => this.answer(`update ${id} v${version} ${each.title}`, () => {
    const task = this.find(id);
    if (task.version !== version) throw new ApiError(409, 'VERSION_CONFLICT', '');
    return Object.assign(task, structuredClone(each), { version: version + 1 });
  });
  remove = (id: string) => this.answer(`remove ${id}`, () => {
    this.find(id);
    this.tasks = this.tasks.filter(task => task.id !== id);
  });
  reorder = (ids: string[]) => this.answer(`order ${ids.join()}`, () => {
    if ([...ids].sort().join() !== this.tasks.map(task => task.id).sort().join()) throw new ApiError(400, 'VALIDATION', '');
    this.tasks = ids.map(id => this.find(id));
  });
  importTasks = (ids: string[]) => this.answer(`import ${ids.join()}`, () => {
    const added = ids.map(id => this.make(input({ title: id })));
    this.tasks.push(...added);
    return added;
  });
  check = (id: string) => this.answer(`check ${id}`, (): CheckResult =>
    ({ status: 'GRADED', passed: 1, total: 1, taskVersion: this.find(id).version, tests: [] }));
}

const store = safeStorage(() => localStorage);
const drafts = () => draftsOf(store, 'q');
const settle = (ms = 0) => vi.advanceTimersByTimeAsync(ms);
const editors: QuizEditor[] = [];

async function open(server: FakeServer): Promise<QuizEditor> {
  const editor = new QuizEditor(server, drafts());
  editors.push(editor);
  editor.start();
  await settle();
  return editor;
}

const question = (editor: QuizEditor, index = 0): Question => editor.getState().questions[index]!;
const titles = (editor: QuizEditor) => editor.getState().questions.map(each => each.fields.title);

beforeEach(() => {
  vi.useFakeTimers();
  localStorage.clear();
});
afterEach(() => {
  editors.splice(0).forEach(editor => editor.stop());
  vi.useRealTimers();
});

describe("o'zi saqlash", () => {
  it("yozish to'xtagach bitta so'rov ketadi", async () => {
    const server = new FakeServer(input());
    const editor = await open(server);
    for (const title of ['B', 'Ba', 'Ban']) {
      editor.edit('t1', { title });
      await settle(500);
    }
    expect(server.log).toEqual([]);
    expect(question(editor).status).toBe('waiting');
    await settle(500);
    expect(server.log).toEqual(['update t1 v0 Ban']);
    expect(question(editor)).toMatchObject({ status: 'saved', version: 1 });
    expect(editor.hasUnsaved()).toBe(false);
    expect(localStorage.length).toBe(0);
  });

  it("so'rovlar navbat bilan ketadi: keyingisi oldingisining versiyasini oladi", async () => {
    const server = new FakeServer(input());
    const editor = await open(server);
    let release = () => {};
    server.gate = new Promise(done => { release = done; });
    editor.edit('t1', { title: 'Bir' });
    await settle(1_000);
    editor.edit('t1', { title: 'Ikki' });
    await settle(5_000);
    editor.edit('t1', { title: 'Uch' });
    await settle(5_000);
    expect(server.log).toEqual(['update t1 v0 Bir']);
    server.gate = null;
    release();
    await settle(1_000);
    expect(server.log).toEqual(['update t1 v0 Bir', 'update t1 v1 Uch']);
    expect(server.tasks[0]).toMatchObject({ title: 'Uch', version: 2 });
    expect(question(editor).status).toBe('saved');
  });

  it("har savol alohida: biri kutib tursa, boshqasi saqlanadi", async () => {
    const server = new FakeServer(input(), input({ title: 'Ikkinchi' }));
    const editor = await open(server);
    editor.edit('t1', { title: '' });
    editor.edit('t2', { title: 'Yangi nom' });
    await settle(1_000);
    expect(server.log).toEqual(['update t2 v0 Yangi nom']);
    expect(question(editor)).toMatchObject({ status: 'invalid', fields: { title: '' } });
    expect(editor.hasUnsaved()).toBe(true);
  });

  it("chegaradan oshgan matn yuborilmaydi va yo'qolmaydi", async () => {
    const server = new FakeServer(input());
    const editor = await open(server);
    const title = 'a'.repeat(81);
    editor.edit('t1', { title });
    await settle(5_000);
    expect(server.log).toEqual([]);
    expect(question(editor).fields.title).toBe(title);
    expect(drafts().all()[0]?.fields.title).toBe(title);
    editor.edit('t1', { title: 'Bank' });
    expect(question(editor).status).toBe('saved');
    expect(drafts().all()).toEqual([]);
  });

  it("server rad etgan maydon o'z joyida ko'rinadi, bo'sh test hisobga kirmaydi", async () => {
    const server = new FakeServer(input());
    const editor = await open(server);
    server.failures.push(new ApiError(400, 'VALIDATION', '', { 'hiddenTests[0].check': 'Xato' }));
    editor.edit('t1', { hiddenTests: [{ uid: 'bosh', check: '', output: ' ' }, { uid: 'b', check: 'x', output: '' }] });
    await settle(1_000);
    expect(question(editor)).toMatchObject({ status: 'invalid', refused: { 'b.check': 'Xato' } });
  });

  it("uzilganda qayta uriniladi, internet qaytsa darhol", async () => {
    const server = new FakeServer(input());
    const editor = await open(server);
    server.failures.push(new NetworkError(), new ApiError(502, 'INTERNAL', ''), new NetworkError());
    editor.edit('t1', { title: 'Yangi' });
    await settle(1_000);
    expect(question(editor).status).toBe('failed');
    expect(drafts().all()).toHaveLength(1);
    await settle(2_000);
    expect(server.log).toHaveLength(2);
    window.dispatchEvent(new Event('online'));
    await settle();
    expect(server.log).toHaveLength(3);
    await settle(15_000);
    expect(server.log).toHaveLength(4);
    expect(question(editor).status).toBe('saved');
    expect(drafts().all()).toEqual([]);
  });

  it("flush kutmasdan saqlaydi va saqlab bo'lmasa shuni aytadi", async () => {
    const server = new FakeServer(input(), input());
    const editor = await open(server);
    editor.edit('t1', { title: 'Yangi' });
    await expect(editor.flush()).resolves.toBe(true);
    editor.edit('t2', { statement: '' });
    await expect(editor.flush()).resolves.toBe(false);
    expect(server.log).toEqual(['update t1 v0 Yangi']);
  });
});

describe('versiya', () => {
  const conflict = async () => {
    const server = new FakeServer(input());
    const editor = await open(server);
    await server.update('t1', 0, input({ title: 'Boshqa oyna' }));
    editor.edit('t1', { title: 'Meniki' });
    await settle(1_000);
    expect(question(editor)).toMatchObject({ status: 'conflict', fields: { title: 'Meniki' }, theirs: { title: 'Boshqa oyna' } });
    server.log.length = 0;
    return { server, editor };
  };

  it("tanlanmaguncha hech narsa yuborilmaydi, yozish esa davom etadi", async () => {
    const { server, editor } = await conflict();
    editor.edit('t1', { title: 'Meniki 2' });
    await expect(editor.flush()).resolves.toBe(false);
    await settle(60_000);
    expect(server.log).toEqual([]);
    expect(drafts().all()[0]?.fields.title).toBe('Meniki 2');
  });

  it('boshqa oynadagisi ochiladi', async () => {
    const { server, editor } = await conflict();
    editor.takeTheirs('t1');
    expect(question(editor)).toMatchObject({ status: 'saved', version: 1, revision: 1, fields: { title: 'Boshqa oyna' } });
    await settle(5_000);
    expect(server.log).toEqual([]);
    expect(editor.hasUnsaved()).toBe(false);
  });

  it('meniki qoladi', async () => {
    const { server, editor } = await conflict();
    editor.keepMine('t1');
    await settle();
    expect(server.log).toEqual(['update t1 v1 Meniki']);
    expect(question(editor)).toMatchObject({ status: 'saved', version: 2 });
  });

  it("o'zimizning javobi yo'qolgan so'rov ziddiyat emas", async () => {
    const server = new FakeServer(input());
    const editor = await open(server);
    server.loseAnswers = 1;
    editor.edit('t1', { title: 'Yangi' });
    await settle(1_000);
    expect(question(editor).status).toBe('failed');
    await settle(2_000);
    expect(question(editor)).toMatchObject({ status: 'saved', version: 1 });
    editor.edit('t1', { title: 'Yana' });
    await settle(1_000);
    expect(server.tasks[0]).toMatchObject({ title: 'Yana', version: 2 });
  });

  it("boshqa oynada o'chirilgan savolni qaytarib qo'shsa bo'ladi", async () => {
    const server = new FakeServer(input(), input({ title: 'Ikkinchi' }));
    const editor = await open(server);
    await server.remove('t1');
    editor.edit('t1', { title: 'Meniki' });
    await settle(1_000);
    expect(question(editor).status).toBe('gone');
    editor.addAgain('t1');
    await settle();
    expect(server.tasks.map(task => task.title)).toEqual(['Ikkinchi', 'Meniki']);
    expect(titles(editor)).toEqual(['Ikkinchi', 'Meniki']);
    expect(editor.hasUnsaved()).toBe(false);
  });
});

describe('yangi savol', () => {
  it("majburiy maydonlar to'lguncha qoralama, keyin bir marta qo'shiladi", async () => {
    const server = new FakeServer(input());
    const editor = await open(server);
    const key = editor.add();
    expect(editor.add()).toBe(key);
    expect(editor.hasUnsaved()).toBe(false);
    editor.edit(key, { title: 'Yangi', statement: 'Shart' });
    await settle(5_000);
    expect(server.log).toEqual([]);
    expect(question(editor, 1)).toMatchObject({ status: 'draft', id: null });
    expect(editor.hasUnsaved()).toBe(true);

    let release = () => {};
    server.gate = new Promise(done => { release = done; });
    editor.edit(key, { sampleCheck: 'print(1)', sampleOutput: '1' });
    await settle(1_000);
    editor.edit(key, { title: 'Yangi nom' });
    server.gate = null;
    release();
    await settle(1_000);
    expect(server.log).toEqual(['create Yangi', 'update t2 v0 Yangi nom']);
    expect(question(editor, 1)).toMatchObject({ key, id: 't2', status: 'saved' });
    expect(localStorage.length).toBe(0);
  });

  it("javobi yo'qolsa ham ikki marta qo'shilmaydi", async () => {
    const server = new FakeServer();
    const editor = await open(server);
    server.loseAnswers = 1;
    const key = editor.add();
    editor.edit(key, filled());
    await settle(1_000);
    expect(question(editor).status).toBe('failed');
    editor.edit(key, { title: 'Tuzatilgan' });
    await settle(2_000);
    expect(server.tasks).toMatchObject([{ id: 't1', title: 'Tuzatilgan' }]);
    expect(question(editor)).toMatchObject({ id: 't1', status: 'saved' });
  });

  it("50 tadan oshsa savol joyida qoladi va sababi ko'rinadi", async () => {
    const server = new FakeServer();
    const editor = await open(server);
    server.failures.push(new ApiError(400, 'VALIDATION', '', { title: "O'yinda ko'pi bilan 50 ta savol bo'lishi mumkin." }));
    const key = editor.add();
    editor.edit(key, filled());
    await settle(1_000);
    expect(question(editor)).toMatchObject({ status: 'invalid', refused: { title: "O'yinda ko'pi bilan 50 ta savol bo'lishi mumkin." } });
  });
});

describe('saqlanmay qolgan matn', () => {
  /** Sahifa yopildi yoki brauzer o'chib qoldi */
  const crash = (editor: QuizEditor) => editor.stop();

  it("qoralama qaytib chiqadi", async () => {
    const server = new FakeServer(input());
    const before = await open(server);
    before.edit(before.add(), { title: 'Yarim savol' });
    crash(before);
    const after = await open(server);
    expect(titles(after)).toEqual(['Bank', 'Yarim savol']);
    expect(question(after, 1).status).toBe('draft');
    expect(drafts().all()).toHaveLength(1);
  });

  it("to'lgan qoralama o'zi qo'shiladi, qo'shilgani esa takrorlanmaydi", async () => {
    const server = new FakeServer();
    const before = await open(server);
    before.edit(before.add(), filled('Tayyor'));
    crash(before);
    const stored = Object.entries(localStorage);
    await open(server);
    await settle(1_000);
    expect(server.log).toEqual(['create Tayyor']);
    // Server qabul qilgan, lekin brauzer buni bilmay o'chgan
    stored.forEach(([key, value]) => localStorage.setItem(key, value as string));
    const again = await open(server);
    await settle(5_000);
    expect(titles(again)).toEqual(['Tayyor']);
    expect(server.tasks).toHaveLength(1);
    expect(localStorage.length).toBe(0);
  });

  const lostEdit = async () => {
    const server = new FakeServer(input());
    const before = await open(server);
    before.edit('t1', { title: 'Tahrir' });
    crash(before);
    return server;
  };

  it("tahrir taklif qilinadi va tiklansa saqlanadi", async () => {
    const server = await lostEdit();
    const editor = await open(server);
    expect(question(editor)).toMatchObject({ status: 'recovery', fields: { title: 'Bank' }, recovered: { fields: { title: 'Tahrir' } } });
    await settle(5_000);
    expect(server.log).toEqual([]);
    editor.restore('t1');
    await settle(1_000);
    expect(server.log).toEqual(['update t1 v0 Tahrir']);
    expect(localStorage.length).toBe(0);
  });

  it("hisobdan chiqilganda brauzerda yechim qolmaydi", async () => {
    await lostEdit();
    localStorage.setItem('kod-oyini:ovozsiz', '1');
    expect(hasDrafts(store)).toBe(true);
    clearDrafts(store);
    expect(hasDrafts(store)).toBe(false);
    expect(Object.keys(localStorage)).toEqual(['kod-oyini:ovozsiz']);
  });

  it("rad etilsa o'chadi", async () => {
    const editor = await open(await lostEdit());
    editor.discardRecovered('t1');
    expect(question(editor)).toMatchObject({ status: 'saved', fields: { title: 'Bank' } });
    expect(localStorage.length).toBe(0);
  });

  it("shu orada savol o'zgargan bo'lsa, tiklangan matn uning ustiga indamay yozilmaydi", async () => {
    const server = await lostEdit();
    await server.update('t1', 0, input({ title: 'Boshqa kompyuter' }));
    const editor = await open(server);
    editor.restore('t1');
    await settle(5_000);
    expect(question(editor)).toMatchObject({ status: 'conflict', fields: { title: 'Tahrir' }, theirs: { title: 'Boshqa kompyuter' } });
    expect(server.tasks[0]?.title).toBe('Boshqa kompyuter');
    editor.keepMine('t1');
    await settle();
    expect(server.tasks[0]).toMatchObject({ title: 'Tahrir', version: 2 });
  });

  it("o'chirilgan savolning tahriri o'zi qaytib qo'shilmaydi", async () => {
    const server = await lostEdit();
    await server.remove('t1');
    server.log.length = 0;
    const editor = await open(server);
    await settle(5_000);
    expect(question(editor)).toMatchObject({ status: 'gone', fields: { title: 'Tahrir' } });
    expect(server.log).toEqual([]);
    await editor.remove('t1');
    expect(localStorage.length).toBe(0);
  });
});

describe("tartib, o'chirish, import", () => {
  const three = () => new FakeServer(input({ title: 'A' }), input({ title: 'B' }), input({ title: 'C' }));

  it("ketma-ket surishlar bitta so'rov bo'ladi", async () => {
    const server = three();
    const editor = await open(server);
    editor.move('t1', 1);
    await settle(200);
    editor.move('t1', 9);
    expect(titles(editor)).toEqual(['B', 'C', 'A']);
    expect(editor.hasUnsaved()).toBe(true);
    await settle(400);
    expect(server.log).toEqual(['order t2,t3,t1']);
    expect(editor.getState().order).toBe('saved');
  });

  it("tartib yo'ldagi qo'shishni kutadi, qoralama surilmaydi", async () => {
    const server = three();
    const editor = await open(server);
    const key = editor.add();
    editor.move(key, 0);
    expect(titles(editor)).toEqual(['A', 'B', 'C', '']);
    editor.edit(key, filled('D'));
    editor.move('t3', 0);
    await editor.flush();
    expect(server.log).toEqual(expect.arrayContaining(['create D', 'order t3,t1,t2,t4']));
    expect(server.tasks.map(task => task.title)).toEqual(['C', 'A', 'B', 'D']);
  });

  it("tartib saqlanmasa qayta uriniladi", async () => {
    const server = three();
    const editor = await open(server);
    server.failures.push(new NetworkError());
    editor.move('t3', 0);
    await settle(400);
    expect(editor.getState().order).toBe('failed');
    await settle(5_000);
    expect(server.tasks.map(task => task.title)).toEqual(['C', 'A', 'B']);
    expect(editor.getState().order).toBe('saved');
  });

  it("o'chirilgan savolning kutib turgan tahriri yuborilmaydi", async () => {
    const server = three();
    const editor = await open(server);
    editor.edit('t2', { title: 'B2' });
    await editor.remove('t2');
    await settle(5_000);
    expect(server.log).toEqual(['remove t2']);
    expect(titles(editor)).toEqual(['A', 'C']);
    expect(localStorage.length).toBe(0);
  });

  it("o'chmasa savol joyida qoladi", async () => {
    const server = three();
    const editor = await open(server);
    server.failures.push(new NetworkError());
    await expect(editor.remove('t1')).rejects.toBeInstanceOf(NetworkError);
    expect(titles(editor)).toEqual(['A', 'B', 'C']);
  });

  it("import qilinganlar qoralamadan oldin turadi", async () => {
    const editor = await open(new FakeServer(input({ title: 'A' })));
    editor.edit(editor.add(), { title: 'Qoralama' });
    await editor.importTasks(['x', 'y']);
    expect(titles(editor)).toEqual(['A', 'x', 'y', 'Qoralama']);
  });
});

describe('yechimni tekshirish', () => {
  it('avval saqlaydi, tahrirdan keyin natija eskiradi', async () => {
    const server = new FakeServer(input());
    const editor = await open(server);
    editor.edit('t1', { solution: 'x = 2' });
    await editor.check('t1');
    expect(server.log).toEqual(['update t1 v0 Bank', 'check t1']);
    expect(question(editor).check).toMatchObject({ state: 'done', result: { taskVersion: 1 } });
    expect(isOutdated(question(editor))).toBe(false);
    editor.edit('t1', { solution: 'x = 3' });
    expect(isOutdated(question(editor))).toBe(true);
    await settle(1_000);
    expect(isOutdated(question(editor))).toBe(true);
  });

  it("saqlab bo'lmasa tekshirmaydi, cheklovda qachon urinishni aytadi", async () => {
    const server = new FakeServer(input());
    const editor = await open(server);
    editor.edit('t1', { statement: '' });
    await editor.check('t1');
    expect(server.log).toEqual([]);
    expect(question(editor).check).toMatchObject({ state: 'failed' });
    editor.edit('t1', { statement: 'Shart' });
    server.failures.push(new ApiError(429, 'RATE_LIMITED', "Ko'p urinish.", {}, 40));
    await editor.check('t1');
    expect(question(editor).check).toEqual({ state: 'failed', message: "Ko'p urinish. 40 soniyadan keyin urinib ko'ring." });
  });
});

it("to'xtatib qayta yoqilsa (React StrictMode) bir marta ochiladi va saqlash ishlayveradi", async () => {
  const server = new FakeServer(input());
  const load = vi.spyOn(server, 'load');
  const editor = new QuizEditor(server, drafts());
  editors.push(editor);
  editor.start();
  editor.stop();
  editor.start();
  await settle();
  expect(load).toHaveBeenCalledOnce();
  editor.edit('t1', { title: 'Yangi' });
  editor.stop();
  await settle(5_000);
  expect(server.log).toEqual([]);
  editor.start();
  await settle(1_000);
  expect(server.log).toEqual(['update t1 v0 Yangi']);
});

it("ochilmasa sababi ajratiladi", async () => {
  const server = new FakeServer();
  server.load = () => Promise.reject(new ApiError(404, 'NOT_FOUND', "Yo'q"));
  expect((await open(server)).getState().phase).toBe('missing');
  server.load = () => Promise.reject(new NetworkError());
  expect((await open(server)).getState().phase).toBe('failed');
});
