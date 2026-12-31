import type { Page } from '@playwright/test';
import type { GameSettings, Quiz, StateResponse } from '../src/api/types.ts';
import { expect, test, type Classroom, type Student, type Teacher } from './play.ts';

/** O'qituvchining sahifalari, xona sozlamalari, o'yindan keyingi oyna va hisobotlar. */

const quiz = (statement: string, over: object = {}) => ({
  type: 'QUIZ', statement, timeLimitSeconds: 60, answers: ['list', 'tuple', 'dict', 'set'].map((text, i) => ({ text, correct: i === 0 })), ...over,
});
const trueFalse = (statement: string) =>
  ({ type: 'TRUE_FALSE', statement, timeLimitSeconds: 60, answers: [{ text: "To'g'ri", correct: true }, { text: "Noto'g'ri", correct: false }] });
const menu = (page: Page) => page.getByRole('navigation', { name: 'Asosiy menyu' });
const overflow = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
const titles = (page: Page) => page.locator('.quiz__name');

/** Xona ochiq, o'quvchilar kirgan. `received`: telefonlarga serverdan kelgan hamma narsa. */
async function lobby(room: Classroom, tasks: object[], names: string[]) {
  const teacher = await room.teacher();
  await teacher.createQuiz('Sinov', [], tasks);
  await teacher.startGame('Sinov');
  const received: string[] = [];
  const students: Student[] = [];
  for (const name of names) {
    const student = await room.student(name, teacher.pin);
    student.page.on('response', async response => { if (response.url().includes('/api/games')) received.push(await response.text().catch(() => '')); });
    student.page.on('websocket', socket => socket.on('framereceived', frame => received.push(String(frame.payload))));
    students.push(student);
  }
  return { teacher, students, received };
}
const setting = async (teacher: Teacher, ...names: string[]) => {
  await teacher.press('Xona sozlamalari');
  const panel = teacher.page.getByRole('dialog', { name: 'Xona sozlamalari' });
  for (const name of names) {
    const option = panel.getByRole('switch', { name });
    const before = await option.isChecked();
    await option.click();
    await expect(option).toBeChecked({ checked: !before });
  }
  await panel.getByRole('button', { name: 'Tayyor' }).click();
  await expect(panel).toBeHidden();
};
const settings = async (teacher: Teacher): Promise<GameSettings> => (await teacher.state()).host!.settings;
const opened = (page: Page) => expect(page.getByRole('timer', { name: /Qolgan vaqt/ })).toBeVisible();

test("bo'limlar: kompyuterda chapda, telefonda pastda; Kashf etish ham shu qobiqda", async ({ room }) => {
  const { page } = await room.teacher();
  await expect(menu(page).getByRole('link')).toHaveText(['Kashf etish', "O'yinlarim", 'Hisobotlar']);
  const side = (await menu(page).boundingBox())!;
  expect(side.x).toBe(0);
  expect(side.height).toBeGreaterThan(400);
  for (const [name, heading] of [['Hisobotlar', 'Hisobotlar'], ['Kashf etish', 'Kashf etish'], ["O'yinlarim", "O'yinlarim"]] as const) {
    await menu(page).getByRole('link', { name }).click();
    await expect(page.getByRole('heading', { name: heading, exact: true })).toBeVisible();
    await expect(menu(page).locator('[aria-current]')).toHaveText([name]);
  }
  await page.goto('/kashf-etish');
  await expect(page.getByText('Bank hisobi').first()).toBeVisible();
  for (const width of [320, 360, 768]) {
    await page.setViewportSize({ width, height: 640 });
    for (const link of await menu(page).getByRole('link').all()) await expect(link).toBeInViewport({ ratio: 1 });
    const bar = (await menu(page).boundingBox())!;
    expect(bar.y + bar.height).toBeCloseTo(640, 0);
    expect(await overflow(page)).toBeLessThanOrEqual(0);
  }
  // Oxirigacha aylantirilganda ham oxirgi karta panel ostida qolmaydi
  await page.evaluate(() => scrollTo(0, document.body.scrollHeight));
  const last = (await page.locator('.lesson').last().boundingBox())!;
  expect(last.y + last.height).toBeLessThanOrEqual((await menu(page).boundingBox())!.y);
});

test("O'yinlarim: qidiruv, tartib, ko'rinish va uch nuqta amallari", async ({ room }) => {
  const teacher = await room.teacher();
  const { page } = teacher;
  await teacher.createQuiz('Vorislik', [], [quiz('Bola klass nimani oladi?'), trueFalse('super() ota klassni chaqiradi.')]);
  await teacher.createQuiz('Abstraksiya', ['Birinchi klass']);
  await expect(titles(page)).toHaveText(['Abstraksiya', 'Vorislik']);
  await expect(page.getByRole('img', { name: 'Birinchi savol: Bola klass nimani oladi?' }).locator('i')).toHaveCount(4);

  await page.getByLabel('Tartib').selectOption("Nomi bo'yicha");
  await teacher.choose('Vorislik', 'Nusxalash');
  await expect(page.getByText('Nusxa tayyor: Vorislik (nusxa)')).toBeVisible();
  await expect(titles(page)).toHaveText(['Abstraksiya', 'Vorislik', 'Vorislik (nusxa)']);
  await teacher.choose('Vorislik (nusxa)', "Nomini o'zgartirish");
  const rename = page.getByRole('dialog', { name: "Nomini o'zgartirish" });
  await expect(rename.getByLabel('Nomi')).toBeFocused();
  await rename.getByLabel('Nomi').fill('Meros');
  await page.keyboard.press('Enter');
  await expect(titles(page)).toHaveText(['Abstraksiya', 'Meros', 'Vorislik']);
  await teacher.loadTasks('Meros');
  expect(teacher.tasks.map(task => task.title)).toEqual(['Bola klass nimani oladi?', 'super() ota klassni chaqiradi.']);

  // Tartib va ko'rinish brauzerda eslab qolinadi
  await page.getByRole('button', { name: "Ro'yxat", exact: true }).click();
  await page.reload();
  await expect(titles(page)).toHaveText(['Abstraksiya', 'Meros', 'Vorislik']);
  await expect(page.getByRole('button', { name: "Ro'yxat", exact: true })).toHaveAttribute('aria-pressed', 'true');

  const search = page.getByRole('searchbox', { name: "O'yin qidirish" });
  await search.fill('mer');
  await expect(titles(page)).toHaveText(['Meros']);
  await expect(page).toHaveURL('/oqituvchi?q=mer');
  await search.fill("yo'q narsa");
  await page.getByRole('button', { name: 'Qidiruvni tozalash' }).click();
  await expect(titles(page)).toHaveCount(3);
  await expect(search).toHaveValue('');
  // Boshqa sahifadan Enter bilan
  await menu(page).getByRole('link', { name: 'Hisobotlar' }).click();
  await expect(page.getByRole('heading', { name: 'Hisobotlar', exact: true })).toBeVisible();
  await search.fill('vor');
  await search.press('Enter');
  await expect(titles(page)).toHaveText(['Vorislik']);

  await teacher.choose('Vorislik', "Sinab ko'rish");
  const preview = page.getByRole('dialog', { name: "Ko'rish" });
  await expect(page.frameLocator('iframe[title="Proyektor"]').locator('.cq__matn')).toHaveText('Bola klass nimani oladi?');
  await preview.getByRole('button', { name: 'Yopish' }).click();
  await expect(page.getByRole('button', { name: 'Amallar: Vorislik' })).toBeFocused();
  expect((await teacher.api<{ total: number }>('GET', '/api/games?state=open')).total).toBe(0);

  await teacher.choose('Vorislik', "O'chirish");
  const question = page.getByRole('dialog', { name: '"Vorislik" o\'chirilsinmi?' });
  await expect(question.getByRole('button', { name: 'Qoldirish' })).toBeFocused();
  await question.getByRole('button', { name: "O'chirish" }).click();
  await expect(page.getByText("O'chirildi: Vorislik")).toBeVisible();
  await search.fill('');
  await expect(titles(page)).toHaveText(['Abstraksiya', 'Meros']);
});

test("o'yin sahifasi: javoblar yashirin, sonlar haqiqiy, boshlash va amallar", async ({ room }) => {
  const teacher = await room.teacher();
  const { page } = teacher;
  await teacher.createQuiz('Vorislik', ['Birinchi klass'], [quiz('Qaysi biri?', { codeBlock: 'x = []\nprint(type(x))', points: 'DOUBLE' })]);
  await page.getByRole('link', { name: 'Vorislik' }).click();
  await expect(page).toHaveURL(/\/oqituvchi\/oyinlar\/[0-9a-f-]{36}$/);
  await expect(page.locator('.oyin__sonlar li')).toHaveText(['2 ta savol', "0 marta o'ynalgan", "0 o'quvchi qatnashgan"]);
  await expect(page.locator('.savol')).toHaveCount(2);
  await expect(page.locator('.savol').nth(1)).toContainText('2 baravar ball');
  await expect(page.getByRole('group', { name: 'Savoldagi kod' })).toContainText('print(type(x))');
  await expect(page.getByText('tuple')).toHaveCount(0);
  await expect(page.getByRole('group', { name: 'Yechim' })).toHaveCount(0);
  await teacher.press("Javoblarni ko'rsatish");
  await expect(page.locator('.savol__javoblar .is-right')).toHaveText(/list/);
  await expect(page.locator('.savol__javoblar .is-wrong')).toHaveCount(3);
  await expect(page.getByRole('group', { name: 'Yechim' })).toContainText('BMW');
  await teacher.press('Javoblarni yashirish');
  await expect(page.getByText('tuple')).toHaveCount(0);

  await teacher.choose('Vorislik', 'Nusxalash');
  await expect(page.getByRole('heading', { name: 'Vorislik (nusxa)' })).toBeVisible();
  await expect(page.locator('.savol')).toHaveCount(2);
  await teacher.choose('Vorislik (nusxa)', "O'chirish");
  await page.getByRole('dialog').getByRole('button', { name: "O'chirish" }).click();
  await expect(titles(page)).toHaveText(['Vorislik']);

  // Tahrirdan qaytganda sahifa yangi matn bilan
  await page.getByRole('link', { name: 'Vorislik' }).click();
  await teacher.press('Tahrirlash');
  await page.getByLabel('Savol nomi').fill('Yangi nom');
  await expect(page.locator('.save')).toHaveText(/^Saqlandi/);
  await page.goBack();
  await expect(page.getByRole('heading', { name: 'Yangi nom' })).toBeVisible();

  await teacher.press('Jonli boshlash');
  await teacher.readPin();
  await room.student('Sevara', teacher.pin);
  const { gameId } = teacher;
  await teacher.begin();
  for (const status of ['QUESTION', 'PODIUM']) {
    const response = await page.request.post(`/api/games/${gameId}/end`, { data: { expectedStatus: status, expectedIndex: 0 }, headers: { Authorization: `Bearer ${teacher.token}` } });
    expect(response.status()).toBe(204);
  }
  await page.goto('/oqituvchi');
  await page.getByRole('link', { name: 'Vorislik' }).click();
  await expect(page.locator('.oyin__sonlar li')).toHaveText(['2 ta savol', "1 marta o'ynalgan", "1 o'quvchi qatnashgan"]);
  await page.locator('.oyin__hisobot a').click();
  await expect(page.getByRole('heading', { name: 'Hisobot: Vorislik' })).toBeVisible();

  room.expected.push(/404/);
  await page.goto(`/oqituvchi/oyinlar/${crypto.randomUUID()}`);
  await expect(page.getByRole('heading', { name: "O'yin topilmadi" })).toBeVisible();
});

test("yo'lda yo'qolgan javob: yangi o'yin ham, nusxa ham bittadan ortmaydi", async ({ room }) => {
  room.expected.push(/ERR_FAILED/);
  const teacher = await room.teacher();
  const { page } = teacher;
  let lost = 0;
  // Server bajaradi, javobi esa yetib kelmaydi
  await page.route(/\/api\/quizzes(\/[^/]+\/copy)?$/, async route => {
    if (route.request().method() !== 'POST' || lost++ % 2) return route.fallback();
    await route.fetch();
    return route.abort();
  });
  const total = async () => (await teacher.api<{ total: number }>('GET', '/api/quizzes')).total;
  await teacher.createBlankQuiz();
  await page.getByLabel('Savol', { exact: true }).fill('Birinchi savol?');
  await expect(page.locator('.save')).toHaveText(/^Saqlanmadi/);
  expect(await total()).toBe(1);
  await teacher.press('Qayta saqlash');
  await expect(page).toHaveURL(/muharrir\/[0-9a-f-]{36}$/);
  expect(await total()).toBe(1);
  await teacher.press('Yopish');
  await page.getByRole('button', { name: 'Baribir chiqish' }).click();

  await teacher.choose("Nomsiz o'yin", 'Nusxalash');
  await expect(page.getByText(/^Nusxa olinmadi/)).toBeVisible();
  await teacher.choose("Nomsiz o'yin", 'Nusxalash');
  await expect(page.getByText("Nusxa tayyor: Nomsiz o'yin (nusxa)")).toBeVisible();
  expect(await total()).toBe(2);
});

test("lobbi: QR kattalashadi, butun ekran, sozlamalar keyingi xonaga ham o'tadi", async ({ room }) => {
  const teacher = await room.teacher();
  const { page } = teacher;
  await teacher.createQuiz('Sinov', [], [quiz('Qaysi biri?')]);
  await teacher.startGame('Sinov');
  await page.getByRole('button', { name: /Skaner qiling/ }).click();
  const big = page.getByRole('dialog', { name: new RegExp(`PIN ${teacher.pin.slice(0, 3)} ${teacher.pin.slice(3)}`) });
  expect((await big.locator('svg').boundingBox())!.width).toBeGreaterThan(350);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: /Skaner qiling/ })).toBeFocused();

  await teacher.press('Butun ekran');
  await expect(page.getByRole('button', { name: 'Butun ekrandan chiqish' })).toBeVisible();
  await teacher.press('Butun ekrandan chiqish');
  await expect(page.getByRole('button', { name: 'Butun ekran', exact: true })).toBeVisible();

  expect(await settings(teacher)).toEqual({ showText: true, shuffleTasks: false, shuffleAnswers: false, autoplay: false, giveNicknames: false });
  await setting(teacher, 'Savollar tartibini aralashtirish', 'Avtomatik davom etish');
  const chosen = { showText: true, shuffleTasks: true, shuffleAnswers: false, autoplay: true, giveNicknames: false };
  expect(await settings(teacher)).toEqual(chosen);
  await page.reload();
  await teacher.press('Xona sozlamalari');
  await expect(page.getByRole('switch', { name: 'Avtomatik davom etish' })).toBeChecked();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: 'Xona sozlamalari' })).toBeFocused();

  await teacher.press('Bekor qilish');
  await page.getByRole('dialog').getByRole('button', { name: "O'yinni bekor qilish" }).click();
  await teacher.startGame('Sinov');
  expect(await settings(teacher)).toEqual(chosen);
});

test("savol matni telefonga chiqmaydi: faqat harflar, proyektorda hammasi", async ({ room }) => {
  const { teacher, students, received } = await lobby(room, [quiz('Yashirin savol?', { codeBlock: 'x = 5' }), trueFalse('Yashirin gap.')], ['Sevara', 'Jasur']);
  const [sevara, jasur] = students as [Student, Student];
  const { page } = teacher;
  await setting(teacher, "Savol matnini telefonda ko'rsatish");
  await teacher.press("O'yinni boshlash");
  await expect(page.locator('.intro__matn')).toHaveText('Yashirin savol?');
  await expect(sevara.heading('Savol proyektorda')).toBeVisible();
  await opened(page);
  await expect(page.locator('.cq__matn')).toHaveText('Yashirin savol?');
  await expect(page.locator('.answers .answer__text')).toHaveText(['list', 'tuple', 'dict', 'set']);
  await expect(sevara.page.getByRole('group', { name: 'Javoblar' }).getByRole('button')).toHaveText(['A', 'B', 'C', 'D']);
  await sevara.choose('A');
  await expect(sevara.page.getByText('Javobingiz: A')).toBeVisible();
  await sevara.page.reload();
  await expect(sevara.heading('Javob yuborildi')).toBeVisible();
  expect(received.filter(text => /Yashirin|x = 5|tuple|print/.test(text)), "matn natijadan oldin telefonga bordi").toEqual([]);
  await page.reload();
  await expect(page.locator('.cq__matn')).toHaveText('Yashirin savol?');
  await jasur.choose('B');
  await expect(sevara.heading("To'g'ri!")).toBeVisible();
  await expect(jasur.page.locator('.togri')).toContainText('A: list');
  await teacher.press('Reytingni ochish');
  await teacher.press('Keyingi savol');
  await opened(page);
  await expect(page.locator('.cq__matn')).toHaveText('Yashirin gap.');
  await expect(jasur.page.getByRole('group', { name: 'Javoblar' }).getByRole('button')).toHaveText(['A', 'B']);
});

test("javoblar tartibi: proyektor va telefonda bir xil, hisobotda ham mos", async ({ room }) => {
  const { teacher, students } = await lobby(room, [quiz('Birinchi?'), quiz('Ikkinchi?'), quiz('Uchinchi?'), quiz("To'rtinchi?")], ['Sevara']);
  const [sevara] = students as [Student];
  const { page } = teacher;
  await setting(teacher, 'Savollar tartibini aralashtirish', 'Javoblar tartibini aralashtirish');
  await teacher.press("O'yinni boshlash");
  const orders: string[] = [];
  for (let i = 0; i < 4; i++) {
    if (i) await teacher.press('Keyingi savol');
    await opened(page);
    const projector = await page.locator('.answers .answer__text').allTextContents();
    await expect(sevara.page.getByRole('group', { name: 'Javoblar' }).locator('.answer__text')).toHaveText(projector);
    orders.push(projector.join());
    await sevara.choose('ABCD'[projector.indexOf('list')] as 'A');
    await expect(sevara.heading("To'g'ri!")).toBeVisible();
    await teacher.press('Reytingni ochish');
  }
  // To'rttasi ham asl tartibda chiqishi ehtimoli 1 / 331 776
  expect(orders.some(order => order !== 'list,tuple,dict,set')).toBe(true);
  const report = await teacher.api<{ tasks: { answers: { text: string; count: number }[] }[] }>('GET', `/api/games/${teacher.gameId}/report`);
  expect(report.tasks.map(({ answers }) => answers.map(({ text }) => text).join())).toEqual(orders);
  expect(report.tasks.every(({ answers }) => answers.every(({ text, count }) => count === (text === 'list' ? 1 : 0)))).toBe(true);
});

test("taxallusni sayt beradi: PIN bilan ham, QR bilan ham yozib bo'lmaydi", async ({ room }) => {
  const { teacher } = await lobby(room, [quiz('Qaysi biri?')], ['Sevara']);
  const { page } = teacher;
  await setting(teacher, 'Taxallusni sayt beradi');
  const { host } = await teacher.state();
  const phone = { viewport: { width: 360, height: 740 }, isMobile: true, hasTouch: true };
  for (const link of ['/', `/?pin=${teacher.pin}&kod=${host!.joinCode}&ism=sayt`]) {
    const student = await room.open(phone);
    await student.goto(link);
    if (link === '/') {
      await student.getByLabel('PIN kod').pressSequentially(teacher.pin);
      await student.getByRole('button', { name: 'Davom etish' }).click();
    }
    await expect(student.getByRole('heading', { name: 'Taxallusni sayt beradi' })).toBeVisible();
    await expect(student.getByRole('textbox')).toHaveCount(0);
    await student.getByRole('button', { name: 'Kirish' }).click();
    await expect(student.locator('.nametag')).toHaveText(/^\S+ \S+$/);
    const given = await student.locator('.nametag').textContent();
    await expect(page.getByRole('button', { name: new RegExp(`^${given}`) })).toBeVisible();
  }
  await expect(page.getByRole('button', { name: /^Sevara/ })).toBeVisible();

  // Havola olingach sozlama o'chirildi: telefon endi taxallus so'raydi
  await setting(teacher, 'Taxallusni sayt beradi');
  room.expected.push(/400/);
  const late = await room.open(phone);
  await late.goto(`/?pin=${teacher.pin}&kod=${host!.joinCode}&ism=sayt`);
  await late.getByRole('button', { name: 'Kirish' }).click();
  await late.getByLabel('Taxallus').fill('Jasur');
  await late.getByRole('button', { name: 'Kirish' }).click();
  await expect(late.getByText('Jasur', { exact: true })).toBeVisible();
});

test("avtomatik davom etish: tugmasiz shohsupagacha, o'yin paytida o'chirib yoqiladi", async ({ room }) => {
  const { teacher, students } = await lobby(room, [quiz('Birinchi?'), quiz('Ikkinchi?')], ['Sevara']);
  const [sevara] = students as [Student];
  const { page } = teacher;
  await setting(teacher, 'Avtomatik davom etish');
  await teacher.press("O'yinni boshlash");
  await opened(page);
  await sevara.choose('A');
  await expect(page.getByRole('button', { name: 'Reytingni ochish' }).locator('.ozi')).toHaveText(/^[1-8]$/);
  // O'chirilsa to'xtab turadi
  await teacher.press("Avtomatik davom etishni o'chirish");
  await expect(page.locator('.ozi')).toHaveCount(0);
  await page.waitForTimeout(9_000);
  await expect(page.locator('.bars')).toBeVisible();
  await teacher.press('Avtomatik davom etishni yoqish');
  await expect(page.locator('.board__name')).toHaveText(['Sevara'], { timeout: 12_000 });
  // Kutmasdan bossa ham bitta bosqich suriladi
  await teacher.press('Keyingi savol');
  await expect(sevara.heading('Ikkinchi?')).toBeVisible();
  await opened(page);
  await sevara.choose('B');
  await expect(page.getByRole('heading', { name: "G'olib: Sevara" })).toBeVisible({ timeout: 40_000 });
  await expect(sevara.heading('Shohsupaga chiqdingiz!')).toBeVisible();
  expect((await teacher.state()).status).toBe('PODIUM');
});

/** Uch savol: biri ballsiz, biri qiyin. Jasur 1-savoldan keyin jim. */
async function played(room: Classroom) {
  const { teacher, students } = await lobby(room, [quiz('Oson savol?'), quiz("Fikringiz qanday?", { points: 'NONE' }), quiz('Qiyin savol?')], ['Madina', 'Jasur', 'Sevara']);
  const [madina, jasur, sevara] = students as [Student, Student, Student];
  const { page } = teacher;
  await setting(teacher, "Savol matnini telefonda ko'rsatish");
  await teacher.press("O'yinni boshlash");
  const answers: ['A' | 'B', 'A' | 'B' | null, 'A' | 'B'][] = [['A', 'A', 'B'], ['B', null, 'B'], ['B', null, 'B']];
  for (const [i, letters] of answers.entries()) {
    if (i) await teacher.press('Keyingi savol');
    await opened(page);
    for (const [j, student] of [madina, jasur, sevara].entries()) if (letters[j]) await student.choose(letters[j]);
    if (letters.includes(null)) await teacher.press('Savolni tugatish');
    await teacher.press('Reytingni ochish');
  }
  await teacher.press("G'oliblarni ko'rsatish");
  await teacher.press("2-o'rinni ochish");
  await teacher.press("G'olibni ochish");
  return teacher;
}

test("o'yindan keyin: qisqa yakun va shu sozlamalar bilan yana o'ynash", async ({ room }) => {
  const teacher = await played(room);
  const { page } = teacher;
  const before = teacher.gameId;
  // Ballsiz savol hisobga kirmaydi: 6 javobdan 2 tasi to'g'ri
  await expect(page.locator('.yakunlov__son dd')).toHaveText(['33%', '3-savol: Qiyin savol?']);
  await teacher.press("Yana o'ynash");
  await expect(page.getByRole('heading', { name: 'Hali hech kim kirmadi' })).toBeVisible();
  expect(teacher.gameId).not.toBe(before);
  expect((await settings(teacher)).showText).toBe(false);
  expect((await teacher.api<StateResponse>('GET', `/api/games/${before}/state`)).status).toBe('FINISHED');
  await teacher.press('Bekor qilish');
  await page.getByRole('dialog').getByRole('button', { name: "O'yinni bekor qilish" }).click();
  await expect(page.getByText("Davom etayotgan o'yin")).toHaveCount(0);
});

test("hisobot: umumiy, ishtirokchilar va savollar", async ({ room }) => {
  const teacher = await played(room);
  const { page } = teacher;
  await teacher.press("Boshqa o'yin tanlash");
  await expect(page.getByRole('heading', { name: "O'yinlarim" })).toBeVisible();
  await expect(page.getByText("Davom etayotgan o'yin")).toHaveCount(0);

  await menu(page).getByRole('link', { name: 'Hisobotlar' }).click();
  await expect(page.locator('.reportrow td').nth(1)).toHaveText('3');
  await expect(page.locator('.reportrow td').nth(2)).toHaveText('33%');
  const file = page.waitForEvent('download');
  await teacher.choose('Sinov', 'CSV yuklab olish');
  expect((await file).suggestedFilename()).toMatch(/^hisobot-Sinov-.*\.csv$/);
  await teacher.choose('Sinov', 'Ochish');

  await expect(page.locator('.halqa b')).toHaveText('33%');
  await expect(page.locator('.umumiy__sonlar dt')).toHaveText(["O'quvchilar", 'Savollar', 'Davomiyligi']);
  await expect(page.getByText('Ballsiz savollar foizga kirmaydi.')).toBeVisible();
  const group = (name: string) => page.getByRole('region', { name }).getByRole('listitem');
  await expect(group('Qiyin savollar')).toHaveText(['3. Qiyin savol?0%']);
  await expect(group('Yordam kerak')).toHaveText(['Sevara0%']);
  await expect(group('Oxirigacha bormadi')).toHaveText(['Jasur2 ta javobsiz']);

  // Ism bosilsa, uning javoblari ochiq holda chiqadi
  await group('Oxirigacha bormadi').getByRole('button').click();
  await expect(page.getByRole('tab', { name: 'Ishtirokchilar' })).toHaveAttribute('aria-selected', 'true');
  const own = page.locator('.javobi li');
  await expect(own).toHaveCount(3);
  await expect(own.nth(0)).toContainText('Javobi: A: list');
  await expect(own.nth(0)).toContainText("To'g'ri");
  await expect(own.nth(1)).toContainText('ballsiz');
  await expect(own.nth(2)).toContainText("Javob yo'q");
  await page.getByRole('button', { name: 'Madina', exact: true }).click();
  await expect(own.nth(2)).toContainText('Javobi: B: tuple');
  await expect(own.nth(2)).toContainText('Xato');
  await page.getByRole('button', { name: 'Madina', exact: true }).click();
  await expect(own).toHaveCount(0);

  await page.getByRole('tab', { name: 'Ishtirokchilar' }).press('ArrowRight');
  await expect(page.getByRole('tab', { name: 'Savollar' })).toBeFocused();
  await expect(page.locator('.table tbody td').filter({ hasText: 'ballsiz' })).toHaveCount(1);
  await page.getByRole('button', { name: '3. Qiyin savol?' }).click();
  await expect(page.locator('.sonlar__son')).toHaveText(["0 ta o'quvchi", "2 ta o'quvchi", "0 ta o'quvchi", "0 ta o'quvchi"]);
  for (const tab of ['Savollar', 'Ishtirokchilar']) {
    await page.getByRole('tab', { name: tab }).click();
    for (const width of [360, 768, 1280, 1920]) {
      await page.setViewportSize({ width, height: 800 });
      expect(await page.locator('.table-wrap').evaluate(box => box.scrollWidth - box.clientWidth), `${tab}, ${width}px`).toBeLessThanOrEqual(0);
    }
  }

  await page.getByRole('tab', { name: 'Umumiy' }).click();
  await teacher.press("O'yinni ko'rish");
  await expect(page.getByRole('heading', { name: 'Sinov', exact: true })).toBeVisible();
  await page.goBack();
  await teacher.press("Yana o'ynash");
  await teacher.readPin();
  expect((await settings(teacher)).showText).toBe(false);

  await page.goto('/oqituvchi/hisobotlar');
  await teacher.choose('Sinov', "O'chirish");
  await page.getByRole('dialog', { name: "Hisobot o'chirilsinmi?" }).getByRole('button', { name: "O'chirish", exact: true }).click();
  await expect(page.getByRole('heading', { name: "Hali hisobot yo'q" })).toBeVisible();
  const { items } = await teacher.api<{ items: { id: string }[] }>('GET', '/api/quizzes');
  expect((await teacher.api<Quiz>('GET', `/api/quizzes/${items[0]!.id}`)).tasks).toHaveLength(3);
});

test("kod savoli hisobotda: yuborilgan kodlar shu yerda ochiladi", async ({ room }) => {
  const teacher = await room.teacher();
  const { page } = teacher;
  await teacher.createQuiz('Kodlar', ['Birinchi klass']);
  await teacher.startGame('Kodlar');
  const sevara = await room.student('Sevara', teacher.pin);
  await teacher.begin();
  await sevara.type(teacher.tasks[0]!.solution);
  await sevara.send();
  await teacher.press('Reytingni ochish');
  await teacher.press("G'oliblarni ko'rsatish");
  await teacher.press("Hisobotni ko'rish");
  await page.getByRole('tab', { name: 'Savollar' }).click();
  await page.getByRole('button', { name: '1. Birinchi klass' }).click();
  await expect(page.getByRole('group', { name: 'Sevara kodi' })).toContainText('brand = "BMW"');
});
