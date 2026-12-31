import { test as base, expect, type Browser, type BrowserContext, type Page } from '@playwright/test';
import type { StateResponse, Task } from '../src/api/types.ts';

export { expect };

const PHONE = { viewport: { width: 360, height: 740 }, isMobile: true, hasTouch: true };
const PROJECTOR = { viewport: { width: 1280, height: 720 } };

/** Bitta sinf: har odam alohida brauzerda. Hamma so'rov va konsol xatolari yozib boriladi. */
export class Classroom {
  readonly foreign: string[] = [];
  readonly errors: string[] = [];
  /** Test ataylab internetni uzsa yoki rad etiladigan so'rov yuborsa, shu xatolar kutilgan bo'ladi. */
  readonly expected: RegExp[] = [];
  private readonly contexts: BrowserContext[] = [];

  constructor(private readonly browser: Browser, private readonly origin: string) {}

  async open(options: object): Promise<Page> {
    const context = await this.browser.newContext({ baseURL: this.origin, locale: 'uz-UZ', ...options });
    this.contexts.push(context);
    context.on('request', request => {
      const url = new URL(request.url());
      if (!['blob:', 'data:'].includes(url.protocol) && url.origin !== this.origin) this.foreign.push(request.url());
    });
    context.on('page', page => {
      page.on('websocket', socket => {
        if (new URL(socket.url()).host !== new URL(this.origin).host) this.foreign.push(socket.url());
      });
      page.on('pageerror', error => this.errors.push(String(error)));
      page.on('console', message => {
        if (message.type() === 'error') this.errors.push(`${message.text()} ${message.location().url}`);
      });
    });
    return context.newPage();
  }

  async teacher(name = 'Dilnoza Karimova'): Promise<Teacher> {
    const teacher = new Teacher(await this.open(PROJECTOR), name);
    await teacher.register();
    return teacher;
  }

  async student(name: string, pin: string, options: object = PHONE): Promise<Student> {
    const student = new Student(await this.open(options), name);
    await student.join(pin);
    return student;
  }

  async close(): Promise<void> {
    await Promise.all(this.contexts.map(context => context.close()));
    expect(this.foreign, 'begona manzilga so\'rov').toEqual([]);
    expect(this.errors.filter(text => !this.expected.some(pattern => pattern.test(text))), 'konsol xatolari').toEqual([]);
  }
}

export const test = base.extend<{ room: Classroom }>({
  room: async ({ browser, baseURL }, provide) => {
    const room = new Classroom(browser, new URL(baseURL!).origin);
    await provide(room);
    await room.close();
  },
});

/** Kod muharririning alohida bo'laklari kelmaydi: internet aynan ular yuklanayotganda uzilgandek. */
export async function loseEditor(page: Page): Promise<string[]> {
  const lost: string[] = [];
  await page.route(/\/assets\/\w*Editor-/, route => {
    lost.push(route.request().url());
    return route.abort('internetdisconnected');
  });
  return lost;
}

export class Teacher {
  readonly email = `sinov-${crypto.randomUUID()}@maktab.example`;
  readonly password = crypto.randomUUID();
  token = '';
  tasks: Task[] = [];
  pin = '';

  constructor(readonly page: Page, readonly name: string) {}

  async register(): Promise<void> {
    const { page } = this;
    await page.goto('/oqituvchi/royxat');
    await page.getByLabel('Ism va familiya').fill(this.name);
    await page.getByLabel('Email').fill(this.email);
    await page.getByLabel('Parol', { exact: true }).fill(this.password);
    const response = page.waitForResponse('**/api/auth/register');
    await page.getByRole('button', { name: 'Hisob ochish' }).click();
    this.token = (await (await response).json() as { accessToken: string }).accessToken;
    await expect(page.getByRole('heading', { name: "O'yinlarim" })).toBeVisible();
  }

  async api<T>(method: string, path: string, data?: unknown): Promise<T> {
    const response = await this.page.request.fetch(path, { method, data, headers: { Authorization: `Bearer ${this.token}` } });
    expect(response.ok(), `${method} ${path}: ${response.status()}`).toBe(true);
    return await response.json() as T;
  }

  /** Tayyor topshiriqlar va berilgan savollardan o'yin. To'g'ridan-to'g'ri API orqali: muharrirning o'zi muharrir.spec da sinaladi. */
  async createQuiz(title: string, taskNames: string[], more: object[] = []): Promise<void> {
    const library = await this.api<{ id: string; title: string }[]>('GET', '/api/library/tasks');
    const { id } = await this.api<{ id: string }>('POST', '/api/quizzes', { title });
    const libraryIds = taskNames.map(name => library.find(task => task.title === name)!.id);
    if (libraryIds.length) await this.api('POST', `/api/quizzes/${id}/tasks/import`, { libraryIds });
    for (const task of more) await this.api('POST', `/api/quizzes/${id}/tasks`, task);
    await this.loadTasks(title);
    await this.page.goto('/oqituvchi');
    await expect(this.page.getByRole('button', { name: `Boshlash: ${title}` })).toBeVisible();
  }

  /** Uch nuqtali ro'yxatdan bitta amal. */
  async choose(title: string, action: string): Promise<void> {
    await this.page.getByRole('button', { name: `Amallar: ${title}`, exact: true }).click();
    await this.page.getByRole('menuitem', { name: action, exact: true }).click();
  }

  async signOut(): Promise<void> {
    await this.page.getByRole('button', { name: /^Hisob:/ }).click();
    await this.page.getByRole('menuitem', { name: 'Chiqish' }).click();
  }

  async loadTasks(title: string): Promise<void> {
    const { items } = await this.api<{ items: { id: string; title: string }[] }>('GET', '/api/quizzes');
    const quiz = items.find(item => item.title === title)!;
    this.tasks = (await this.api<{ tasks: Task[] }>('GET', `/api/quizzes/${quiz.id}`)).tasks;
  }

  /** "Bo'sh o'yin": nom so'ralmaydi, darhol muharrir va bitta bo'sh test savoli. */
  async createBlankQuiz(): Promise<QuizEditorPage> {
    const { page } = this;
    await page.getByRole('link', { name: 'Yaratish' }).click();
    await page.getByRole('dialog', { name: "Yangi o'yin" }).getByRole('button', { name: "Bo'sh o'yin" }).click();
    await expect(page.getByRole('heading', { name: "Nomsiz o'yin" })).toBeVisible();
    return new QuizEditorPage(page);
  }

  async openEditor(title: string): Promise<QuizEditorPage> {
    await this.choose(title, 'Tahrirlash');
    // Nomi ro'yxatdagi kartada ham sarlavha: avval muharrirning o'zi, keyin savollar yuklangani
    await expect(this.page.getByRole('button', { name: 'Yopish' })).toBeVisible();
    await expect(this.page.getByRole('heading', { name: title, exact: true })).toBeVisible();
    return new QuizEditorPage(this.page);
  }

  async startGame(title: string): Promise<void> {
    await this.page.getByRole('button', { name: `Boshlash: ${title}` }).click();
    await this.readPin();
  }

  async readPin(): Promise<void> {
    this.pin = (await this.page.locator('.pin__code').innerText()).replace(/\D/g, '');
    expect(this.pin).toMatch(/^[1-9]\d{5}$/);
  }

  get gameId(): string {
    return this.page.url().split('/').at(-1)!;
  }

  state = () => this.api<StateResponse>('GET', `/api/games/${this.gameId}/state`);

  press = (name: string) => this.page.getByRole('button', { name, exact: true }).click();

  async begin(): Promise<void> {
    await this.press("O'yinni boshlash");
    await expect(this.page.getByRole('timer', { name: /Qolgan vaqt/ })).toBeVisible();
  }
}

/** Savollar muharriri. Bitta savolning maydonlari ekranda, qolganlari chapdagi ro'yxatda. */
export class QuizEditorPage {
  constructor(readonly page: Page) {}

  get list() {
    return this.page.getByRole('navigation', { name: 'Savollar' });
  }

  get names() {
    return this.list.locator('.slide__name');
  }

  get saveState() {
    return this.page.locator('.save');
  }

  get quizId(): string {
    return this.page.url().split('/').at(-1)!;
  }

  press = (name: string | RegExp) => this.page.getByRole('button', { name, exact: true }).click();

  async code(label: string, text: string): Promise<void> {
    const field = this.page.getByRole('textbox', { name: label, exact: true });
    await field.fill(text);
    await expect.poll(async () => (await field.locator('.cm-line').allTextContents()).join('\n')).toBe(text);
  }

  async hiddenTest(number: number, check: string, output: string): Promise<void> {
    await this.press("Test qo'shish");
    await this.code(`${number}-test: tekshiruv kodi`, check);
    await this.page.getByLabel(`${number}-test: kutilgan natija`).fill(output);
    await this.press('Tayyor');
  }

  /** "Qo'shish" panelidan yangi savol. */
  async add(type: 'Test' | "To'g'ri yoki noto'g'ri" | 'Kod yozish'): Promise<void> {
    await this.press("Qo'shish");
    await this.page.getByRole('dialog', { name: "Savol qo'shish" }).getByRole('button', { name: new RegExp(`^${type}`) }).click();
  }

  /** Test savolini to'ldiradi, `correct` lar belgilanadi. */
  async quiz(question: string, answers: string[], correct: number[]): Promise<void> {
    await this.page.getByLabel('Savol', { exact: true }).fill(question);
    for (const [i, text] of answers.entries()) await this.page.getByLabel(`${'ABCD'[i]} javobi`, { exact: true }).fill(text);
    for (const i of correct) await this.mark(i);
  }

  mark = (index: number) => this.page.getByLabel(`${'ABCD'[index]} javobi to'g'ri`).check();

  async rename(title: string): Promise<void> {
    await this.press('Sozlamalar');
    await this.page.getByLabel('Nomi', { exact: true }).fill(title);
    await this.press('Tayyor');
    await expect(this.page.getByRole('heading', { name: title, exact: true })).toBeVisible();
  }

  /** Saqlash, keyin "O'yin tayyor" oynasidan jonli o'yin. */
  async start(): Promise<void> {
    await this.press('Saqlash');
    await this.page.getByRole('dialog', { name: "O'yin tayyor" }).getByRole('button', { name: 'Jonli boshlash' }).click();
  }

  saved = () => expect(this.saveState).toHaveText(/^Saqlandi \d\d:\d\d$/);

  open = (name: string) => this.list.getByRole('button', { name: new RegExp(`^\\d+-savol: ${name}`) }).click();
}

export class Student {
  constructor(readonly page: Page, readonly name: string) {}

  /** QR havolasi kabi: PIN manzilda, faqat taxallus so'raladi. */
  async join(pin: string): Promise<void> {
    await this.page.goto(`/?pin=${pin}`);
    await this.enter();
  }

  /** PIN ni proyektordan qarab yozadi. */
  async typePin(pin: string): Promise<void> {
    await this.page.goto('/');
    await this.page.getByLabel('PIN kod').pressSequentially(pin);
    await this.press('Davom etish');
    await this.enter();
  }

  private async enter(): Promise<void> {
    await this.page.getByLabel('Taxallus').fill(this.name);
    await this.page.getByRole('button', { name: 'Kirish' }).click();
    await expect(this.page.getByText(this.name, { exact: true })).toBeVisible();
  }

  get editor() {
    return this.page.getByRole('textbox', { name: 'Python kodi' });
  }

  get lint() {
    return this.page.locator('.lint');
  }

  /** Haqiqiy klaviatura bilan yozadi: qavslar o'zi yopiladi, qator o'zi suriladi. */
  async type(code: string): Promise<void> {
    const { keyboard } = this.page;
    await this.editor.click();
    await keyboard.press('Control+a');
    await keyboard.press('Delete');
    for (const [i, line] of code.split('\n').entries()) {
      if (i) {
        await keyboard.press('Enter');
        await keyboard.press('Shift+Home');
      }
      await keyboard.type(line);
    }
    await expect.poll(() => this.code()).toBe(code);
  }

  async code(): Promise<string> {
    return (await this.page.locator('.cm-line').allTextContents()).join('\n');
  }

  press = (name: string) => this.page.getByRole('button', { name, exact: true }).click();

  async send(): Promise<void> {
    await this.press('Javobni yuborish');
    await expect(this.page.getByRole('heading', { name: /Javob yuborildi|Kod tekshirilmoqda/ }).or(this.page.locator('.result__word'))).toBeVisible();
  }

  /** Test savoli: javob tugmasi harfi bilan. */
  answer = (letter: 'A' | 'B' | 'C' | 'D') => this.page.getByRole('group', { name: 'Javoblar' }).locator(`.answer--${letter.toLowerCase()}`);

  async choose(letter: 'A' | 'B' | 'C' | 'D'): Promise<void> {
    await this.answer(letter).tap();
    await expect(this.answer(letter)).toHaveCount(0);
  }

  async skip(): Promise<void> {
    await this.press("O'tkazib yuborish");
    await this.page.getByRole('dialog').getByRole('button', { name: "O'tkazib yuborish" }).click();
    await expect(this.page.getByRole('heading', { name: "O'tkazib yubordingiz" })).toBeVisible();
  }

  heading = (name: string | RegExp) => this.page.getByRole('heading', { name });
}
