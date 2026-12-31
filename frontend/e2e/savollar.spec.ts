import type { Page } from '@playwright/test';
import type { Report } from '../src/api/types.ts';
import { expect, Student, test, type Classroom, type Teacher } from './play.ts';

/** Test savollari: yangi muharrirda tuzish va ular bilan o'ynash. */

const quiz = (statement: string, correct: number, over: object = {}) => ({
  type: 'QUIZ', statement, timeLimitSeconds: 60, answers: ['list', 'tuple', 'dict', 'set'].map((text, i) => ({ text, correct: i === correct })), ...over,
});
const trueFalse = (statement: string, correct: boolean, over: object = {}) => ({
  type: 'TRUE_FALSE', statement, timeLimitSeconds: 60, answers: [{ text: "To'g'ri", correct }, { text: "Noto'g'ri", correct: !correct }], ...over,
});
const bars = (page: Page) => page.getByRole('list', { name: 'Javoblar soni' }).locator('.bars__son');

/** Xona ochilgan, o'quvchilar kirgan. Har telefon nima yuklagani va serverdan nima olgani yoziladi. */
async function lobby(room: Classroom, names: string[], title: string, codes: string[], tasks: object[]) {
  const teacher = await room.teacher();
  await teacher.createQuiz(title, codes, tasks);
  await teacher.startGame(title);
  const loaded: string[] = [];
  const received: string[] = [];
  const students: Student[] = [];
  for (const name of names) {
    const page = await room.open({ viewport: { width: 360, height: 740 }, isMobile: true, hasTouch: true });
    page.on('request', request => loaded.push(request.url()));
    page.on('response', async response => { if (response.url().includes('/api/games')) received.push(await response.text().catch(() => '')); });
    page.on('websocket', socket => socket.on('framereceived', frame => received.push(String(frame.payload))));
    const student = new Student(page, name);
    await student.join(teacher.pin);
    students.push(student);
  }
  return { teacher, students, loaded, received };
}
const open = async (teacher: Teacher) => {
  await teacher.press("O'yinni boshlash");
  await expect(teacher.page.getByRole('timer', { name: /Qolgan vaqt/ })).toBeVisible();
};

test("o'qituvchi noldan, faqat bosib, uch turdagi savolli o'yin tuzadi va boshlaydi", async ({ room }) => {
  const teacher = await room.teacher();
  const { page } = teacher;
  const editor = await teacher.createBlankQuiz();
  await expect(page.getByLabel('Savol', { exact: true })).toBeFocused();
  await expect(page).toHaveURL(/muharrir\/yangi$/);

  await page.keyboard.type('Bu kod nima chiqaradi?');
  // Birinchi harfdan keyin o'yin yaratiladi, manzil almashadi, yozuv va fokus joyida
  await expect(page).toHaveURL(/muharrir\/[0-9a-f-]{36}$/);
  await expect(page.getByLabel('Savol', { exact: true })).toBeFocused();
  await expect(page.getByText("To'ldiring: kamida ikkita javob, to'g'ri javob belgisi.")).toBeVisible();
  await editor.press("Python kodi qo'shish");
  await editor.code('Savoldagi kod', 'x = [1, 2]\nprint(type(x))');
  await page.getByLabel('A javobi', { exact: true }).fill('list');
  await page.keyboard.press('Enter');
  await expect(page.getByLabel('B javobi', { exact: true })).toBeFocused();
  await page.keyboard.type('tuple');
  await editor.mark(0);
  await editor.saved();
  await page.getByLabel('Vaqt').selectOption('30 soniya');
  await page.getByRole('radio', { name: /2 baravar/ }).check();

  await editor.add("To'g'ri yoki noto'g'ri");
  await expect(page.getByLabel('Savol', { exact: true })).toBeFocused();
  await page.keyboard.type("Ro'yxat o'zgaradimi?");
  await editor.mark(1);
  await editor.mark(0);
  await expect(page.getByLabel("B javobi to'g'ri")).not.toBeChecked();

  await editor.add('Kod yozish');
  await page.getByLabel('Savol nomi').fill('Ikki baravar');
  await page.getByLabel('Shart').fill('double(n) yozing.');
  await editor.code('Namuna test', 'print(double(4))');
  await page.getByLabel('Namuna testning kutilgan natijasi').fill('8');
  await editor.code('Yechim', 'def double(n):\n    return n * 2');
  await editor.rename('Aralash');

  await editor.press('Saqlash');
  const ready = page.getByRole('dialog', { name: "O'yin tayyor" });
  await expect(ready).toContainText('"Aralash" saqlandi: 3 ta savol.');
  await teacher.loadTasks('Aralash');
  expect(teacher.tasks.map(({ type, points, timeLimitSeconds, title }) => [type, points, timeLimitSeconds, title])).toEqual([
    ['QUIZ', 'DOUBLE', 30, 'Bu kod nima chiqaradi?'], ['TRUE_FALSE', 'STANDARD', 20, "Ro'yxat o'zgaradimi?"], ['CODE', 'STANDARD', 120, 'Ikki baravar']]);
  expect(teacher.tasks[0]).toMatchObject({ codeBlock: 'x = [1, 2]\nprint(type(x))', answers: [{ text: 'list', correct: true }, { text: 'tuple', correct: false }] });
  await ready.getByRole('button', { name: 'Jonli boshlash' }).click();
  await teacher.readPin();
});

test("faqat testli o'yin: 3 o'quvchi, Python yuklanmaydi, to'g'ri javob oldindan kelmaydi", async ({ room }) => {
  const { teacher, students, loaded, received } = await lobby(room, ['Madina', 'Jasur', 'Sevara'], 'Testlar', [],
    [quiz('print(type([])) nima chiqaradi?', 0, { codeBlock: 'x = []\nprint(type(x))' }), trueFalse("Ro'yxat o'zgaradimi?", true, { points: 'DOUBLE' })]);
  const [madina, jasur, sevara] = students as [Student, Student, Student];
  const { page } = teacher;
  await expect(page.getByText('Python hali yuklanmoqda')).toHaveCount(0);
  await expect(page.getByText(/[Tt]ekshiruvchi/)).toHaveCount(0);
  await expect(madina.page.getByText('Python')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Madina, tayyor. Chiqarish' })).toBeVisible();

  await teacher.press("O'yinni boshlash");
  await expect(madina.heading('Tayyorlaning')).toBeVisible();
  // Avval faqat matn, javoblar keyin
  await expect(madina.heading('print(type([])) nima chiqaradi?')).toBeVisible();
  await expect(madina.page.getByRole('group', { name: 'Javoblar' })).toHaveCount(0);
  await expect(page.getByText("Savolni o'qing, javoblar hozir chiqadi")).toBeVisible();
  await expect(page.getByRole('list', { name: 'Javoblar', exact: true })).toBeVisible();
  await expect(madina.page.getByRole('group', { name: 'Savoldagi kod' })).toContainText('print(type(x))');

  await madina.choose('A');
  await expect(madina.heading('Javob yuborildi')).toBeVisible();
  await expect(madina.page.getByText('Javobingiz: A: list')).toBeVisible();
  await jasur.choose('C');
  await expect(page.getByLabel('2 / 3 javob berdi')).toBeVisible();
  expect(received.filter(text => /correct|CORRECT|WRONG|solution/.test(text)), "to'g'ri javob oldindan keldi").toEqual([]);

  await teacher.press('Savolni tugatish');
  await expect(bars(page)).toHaveText(['1', '0', '1', '0']);
  await expect(page.locator('.answers .is-right')).toHaveText(/list/);
  await expect(page.locator('.answers .is-wrong')).toHaveCount(3);
  await expect(page.getByText('1 tasi javob bermadi')).toBeVisible();
  await expect(madina.heading("To'g'ri!")).toBeVisible();
  await expect(jasur.heading('Xato')).toBeVisible();
  await expect(jasur.page.locator('.togri')).toContainText('A: list');
  await expect(sevara.page.getByText('Vaqt ichida javob tanlanmadi.')).toBeVisible();

  await teacher.press('Reytingni ochish');
  await teacher.press('Keyingi savol');
  await expect(jasur.page.getByText('2 baravar ball')).toBeVisible();
  for (const student of students) await student.choose('A');
  // Hamma yubordi: natija kutmasdan ochiladi
  await expect(bars(page)).toHaveText(['3', '0'], { timeout: 3_000 });
  await expect(madina.page.getByText('Ketma-ket 2 ta uchun')).toBeVisible();
  await expect(madina.page.getByText('Tezlik uchun, 2 baravar')).toBeVisible();
  await teacher.press('Reytingni ochish');
  await teacher.press("G'oliblarni ko'rsatish");
  await teacher.press("2-o'rinni ochish");
  await teacher.press("G'olibni ochish");
  await expect(page.getByRole('heading', { name: "G'olib: Madina" })).toBeVisible();
  expect(loaded.filter(url => /pyodide|python\/worker|CodeEditor/.test(url)), 'Python yuklandi').toEqual([]);

  const { gameId } = teacher;
  await teacher.press("Hisobotni ko'rish");
  await page.getByRole('tab', { name: 'Savollar' }).click();
  await page.getByRole('button', { name: /^1\. print/ }).click();
  await expect(page.locator('.sonlar__son')).toHaveText(['1 ta o\'quvchi', '0 ta o\'quvchi', '1 ta o\'quvchi', '0 ta o\'quvchi']);
  await expect(page.locator('.sonlar li').first()).toContainText("To'g'ri javob");
  await expect(page.getByRole('cell', { name: "To'g'ri/noto'g'ri" })).toBeVisible();
  const report = await teacher.api<Report>('GET', `/api/games/${gameId}/report`);
  expect(report.tasks.map(task => task.type)).toEqual(['QUIZ', 'TRUE_FALSE']);
});

test("aralash o'yin: test va kod savoli bir o'yinda", async ({ room }) => {
  const { teacher, students, loaded } = await lobby(room, ['Madina', 'Jasur', 'Sevara'], 'Aralash', ['Birinchi klass'], [quiz('Qaysi biri kalit bilan ishlaydi?', 2)]);
  const [madina, jasur, sevara] = students as [Student, Student, Student];
  await expect(madina.page.getByText('Python tayyor')).toBeVisible({ timeout: 60_000 });
  await expect(teacher.page.getByText('Tekshiruvchi ishlayapti')).toBeVisible();
  await open(teacher);
  await madina.type(teacher.tasks[0]!.solution);
  await madina.send();
  await jasur.skip();
  await sevara.skip();
  await expect(madina.heading("To'g'ri!")).toBeVisible();
  await expect(teacher.page.getByRole('group', { name: 'Namuna yechim' })).toBeVisible();
  await teacher.press('Reytingni ochish');
  await teacher.press('Keyingi savol');
  await expect(madina.heading('Qaysi biri kalit bilan ishlaydi?')).toBeVisible();
  for (const student of [madina, jasur, sevara]) await student.choose('C');
  await expect(bars(teacher.page)).toHaveText(['0', '0', '3', '0']);
  await expect(madina.page.getByText('Ketma-ket 2 ta uchun')).toBeVisible();
  expect(loaded.some(url => url.includes('pyodide'))).toBe(true);
});

test("ikki marta va ikki xil javob bosilsa bittasi ketadi, sahifa yangilansa ham tugmalar qaytmaydi", async ({ room }) => {
  const { teacher, students } = await lobby(room, ['Sevara', 'Jasur'], 'Testlar', [], [quiz('Qaysi biri?', 1)]);
  const [sevara, jasur] = students as [Student, Student];
  await open(teacher);
  await expect(sevara.answer('B')).toBeVisible();
  const sent: unknown[] = [];
  sevara.page.on('request', request => { if (request.url().endsWith('/submissions')) sent.push(request.postDataJSON()); });
  // Bitta hodisada ketma-ket: qayta chizilishini kutmasdan
  await sevara.page.evaluate(() => {
    const [a, b] = document.querySelectorAll<HTMLElement>('.tanlov__javoblar button');
    b!.click();
    a!.click();
    b!.click();
  });
  await expect(sevara.heading('Javob yuborildi')).toBeVisible();
  expect(sent).toMatchObject([{ answer: 1 }]);
  await sevara.page.reload();
  await expect(sevara.heading('Javob yuborildi')).toBeVisible();
  await expect(sevara.page.locator('.tanlov__javoblar')).toHaveCount(0);
  await expect(teacher.page.getByLabel('1 / 2 javob berdi')).toBeVisible();
  await jasur.choose('A');
  await expect(sevara.heading("To'g'ri!")).toBeVisible();
  await sevara.page.reload();
  await expect(sevara.page.locator('.togri')).toContainText('B: tuple');
});

test("internet yo'q paytda bosilgan javob saqlanadi va qaytganda ketadi", async ({ room }) => {
  room.expected.push(/ERR_INTERNET_DISCONNECTED/, /WebSocket/);
  const { teacher, students } = await lobby(room, ['Sevara', 'Jasur'], 'Testlar', [], [quiz('Qaysi biri?', 1)]);
  const [sevara, jasur] = students as [Student, Student];
  await open(teacher);
  await expect(sevara.answer('B')).toBeVisible();
  await sevara.page.context().setOffline(true);
  await sevara.answer('B').tap();
  await expect(sevara.heading('Javob hali yuborilmadi')).toBeVisible();
  expect((await teacher.state()).host!.submitted).toBe(0);
  await sevara.page.context().setOffline(false);
  await expect(sevara.heading('Javob yuborildi')).toBeVisible();
  await expect(teacher.page.getByLabel('1 / 2 javob berdi')).toBeVisible();
  await jasur.choose('A');
  await expect(sevara.heading("To'g'ri!")).toBeVisible();
});

test("o'qituvchi test savolining har bosqichida sahifani yangilaydi", async ({ room }) => {
  const { teacher, students: [sevara] } = await lobby(room, ['Sevara'], 'Testlar', [], [quiz('Qaysi biri?', 1)]);
  const { page } = teacher;
  await teacher.press("O'yinni boshlash");
  await expect(page.getByText("Savolni o'qing, javoblar hozir chiqadi")).toBeVisible();
  await page.reload();
  await expect(page.getByLabel('0 / 1 javob berdi')).toBeVisible();
  await page.reload();
  await expect(page.getByLabel('0 / 1 javob berdi')).toBeVisible();
  await sevara!.choose('B');
  await expect(bars(page)).toHaveText(['0', '1', '0', '0']);
  await page.reload();
  await expect(bars(page)).toHaveText(['0', '1', '0', '0']);
});

test("kichik telefonda uzun savol va kod: javoblar ko'rinib turadi, kod bittada topiladi", async ({ room }) => {
  const code = Array.from({ length: 12 }, (_, i) => `juda_uzun_nomli_ozgaruvchi_${i} = ${i} * 1_000_000`).join('\n');
  const { teacher, students: [sevara] } = await lobby(room, ['Sevara'], 'Uzun', [], [quiz('Savol matni uzun. '.repeat(16).trim(), 1, { codeBlock: code })]);
  const { page } = sevara!;
  await page.setViewportSize({ width: 320, height: 568 });
  await open(teacher);
  for (const letter of ['A', 'B', 'C', 'D'] as const) await expect(sevara!.answer(letter)).toBeInViewport({ ratio: 0.9 });
  const last = page.getByText('juda_uzun_nomli_ozgaruvchi_11');
  await expect(last).not.toBeInViewport();
  const more = page.getByRole('button', { name: 'Davomi pastda' });
  for (let i = 0; i < 6 && await more.isVisible(); i++) {
    await more.tap();
    await page.waitForTimeout(500);
  }
  await expect(last).toBeInViewport();
  // Uzun qator faqat kod ichida suriladi
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
  await sevara!.choose('B');
});

test("Saqlash: chala savollar sababi bilan aytiladi, Tuzatish o'sha savolni ochadi", async ({ room }) => {
  const teacher = await room.teacher();
  const { page } = teacher;
  const editor = await teacher.createBlankQuiz();
  await editor.quiz('Birinchi savol?', ['a', 'b'], [0]);
  await editor.add('Test');
  await editor.quiz('Belgisiz savol?', ['a', 'b'], []);
  await editor.add("To'g'ri yoki noto'g'ri");
  await editor.add('Kod yozish');
  await page.getByLabel('Savol nomi').fill('Chala kod');

  await editor.press('Saqlash');
  const dialog = page.getByRole('dialog', { name: "Bu o'yin hali tayyor emas" });
  await expect(dialog).toContainText('hozircha 1 tasi tayyor');
  await expect(dialog.locator('.chala__savol')).toHaveCount(3);
  await expect(dialog.locator('.chala__savol').nth(0).getByRole('listitem')).toHaveText(["To'g'ri javob belgilanmagan"]);
  await expect(dialog.locator('.chala__savol').nth(1).getByRole('listitem')).toHaveText(['Savol yozilmagan', "To'g'ri javob belgilanmagan"]);
  await expect(dialog.locator('.chala__savol').nth(2).getByRole('listitem')).toHaveText(['Shart yozilmagan', 'Namuna test yozilmagan', 'Kutilgan natija yozilmagan']);
  await dialog.getByRole('button', { name: '2-savolni tuzatish' }).click();
  await expect(page.getByLabel('Savol', { exact: true })).toHaveValue('Belgisiz savol?');
  await editor.mark(1);
  await editor.press("3-savol: Savol yozilmagan. To'g'ri/noto'g'ri");
  await editor.press("O'chirish"); // tegilmagan savol so'ralmasdan o'chadi
  await expect(editor.names).toHaveCount(3);

  await editor.press('Saqlash');
  await expect(dialog.locator('.chala__savol')).toHaveCount(1);
  await dialog.getByRole('button', { name: "Qoralama bo'lib qolsin" }).click();
  await expect(page.getByText(/^2 ta savol,/)).toBeVisible();
  await expect(page.getByText('Tugallanmagan')).toBeVisible();
  await teacher.openEditor("Nomsiz o'yin");
  await expect(editor.names).toHaveText(['Birinchi savol?', 'Belgisiz savol?', 'Chala kod']);
});

test("Ko'rish: proyektor va telefon yonma-yon, o'yin yaratilmaydi", async ({ room }) => {
  const teacher = await room.teacher();
  await teacher.createQuiz('Aralash', ['Birinchi klass'], [quiz('Qaysi biri?', 1, { codeBlock: 'x = 1' }), trueFalse('Shundaymi?', true)]);
  const { page } = teacher;
  const editor = await teacher.openEditor('Aralash');
  const calls: string[] = [];
  page.on('request', request => { if (request.url().includes('/api/')) calls.push(request.url()); });
  await editor.press("Ko'rish");
  const dialog = page.getByRole('dialog', { name: "Ko'rish" });
  const projector = page.frameLocator('iframe[title="Proyektor"]');
  const phone = page.frameLocator('iframe[title="O\'quvchi telefoni"]');
  await expect(projector.locator('.qcard h1')).toHaveText('Birinchi klass');
  await expect(phone.locator('.codewrap h1')).toHaveText('Birinchi klass');
  await dialog.getByRole('button', { name: 'Keyingi savol' }).click();
  await expect(projector.locator('.cq__matn')).toHaveText('Qaysi biri?');
  await expect(projector.locator('.answers li')).toHaveCount(4);
  await expect(phone.locator('.tanlov__javoblar button')).toHaveCount(4);
  // Uslublar iframe ichida ham ishlaydi (CSP bilan birga)
  expect(await phone.locator('.answer--a').evaluate(element => getComputedStyle(element).backgroundColor)).toBe('rgb(255, 216, 74)');
  await dialog.getByRole('button', { name: 'Keyingi savol' }).click();
  await expect(phone.locator('.tanlov__javoblar button')).toHaveCount(2);
  await expect(dialog.getByRole('button', { name: 'Keyingi savol' })).toBeDisabled();
  await dialog.getByRole('button', { name: 'Oldingi savol' }).click();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  expect(calls).toEqual([]);
});

test("nusxa, vaqtni hammaga qo'llash, tur almashtirish va tartib", async ({ room }) => {
  const teacher = await room.teacher();
  await teacher.createQuiz('Sinov', ['Birinchi klass'], [quiz('Birinchi?', 1), quiz('Ikkinchi?', 1), trueFalse('Uchinchi?', true)]);
  const { page } = teacher;
  const editor = await teacher.openEditor('Sinov');
  const saved = async () => { await teacher.loadTasks('Sinov'); return teacher.tasks.map(task => `${task.type} ${task.title} ${task.timeLimitSeconds}`); };
  await editor.open('Birinchi\\?');
  await editor.press('2-savoldan nusxa olish');
  await expect(editor.names).toHaveText(['Birinchi klass', 'Birinchi?', 'Birinchi?', 'Ikkinchi?', 'Uchinchi?']);
  await page.getByLabel('Savol', { exact: true }).fill('Nusxa?');
  await page.getByLabel('Vaqt').selectOption('10 soniya');
  await editor.press("Hamma test savoliga qo'llash");
  await expect(page.getByText("Test va to'g'ri/noto'g'ri savollari: yana 3 tasiga 10 soniya qo'yildi.")).toBeVisible();
  await expect.poll(saved).toEqual(['CODE Birinchi klass 120', 'QUIZ Birinchi? 10', 'QUIZ Nusxa? 10', 'QUIZ Ikkinchi? 10', 'TRUE_FALSE Uchinchi? 10']);

  await page.getByLabel('Savol turi').selectOption("To'g'ri yoki noto'g'ri");
  const dialog = page.getByRole('dialog', { name: 'Savol turi almashsinmi?' });
  await expect(dialog).toContainText('bular qolmaydi: javoblar.');
  await dialog.getByRole('button', { name: 'Qoldirish' }).click();
  await expect(page.getByLabel('Savol turi')).toHaveValue('QUIZ');
  await page.getByLabel('Savol turi').selectOption("To'g'ri yoki noto'g'ri");
  await dialog.getByRole('button', { name: 'Almashtirish' }).click();
  await expect(page.getByLabel('Savol', { exact: true })).toHaveValue('Nusxa?');
  await editor.mark(1);
  await editor.saved();
  await expect.poll(saved).toContain('TRUE_FALSE Nusxa? 10');
});

test("tayyor savollardan yangi o'yin; bo'sh qoldirilgan yangi o'yin ro'yxatda qolmaydi", async ({ room }) => {
  const teacher = await room.teacher();
  const { page } = teacher;
  await page.getByRole('link', { name: 'Yaratish' }).click();
  await page.getByRole('dialog', { name: "Yangi o'yin" }).getByRole('button', { name: 'Tayyor savollardan' }).click();
  const dialog = page.getByRole('dialog', { name: 'Tayyor savollardan' });
  await dialog.getByRole('checkbox', { name: 'Hisoblagich', exact: true }).check();
  await dialog.getByRole('button', { name: "O'yin yaratish" }).click();
  await expect(page.locator('.slide__name')).toHaveText(['Hisoblagich']);
  await page.getByRole('button', { name: 'Yopish' }).click();
  await expect(page.getByText("1 ta o'yin")).toBeVisible();

  // Yozib, keyin o'chirib tashlangan
  const editor = await teacher.createBlankQuiz();
  await page.getByLabel('Savol', { exact: true }).fill('Xato');
  await expect(page).toHaveURL(/muharrir\/[0-9a-f-]{36}$/);
  await page.getByLabel('Savol', { exact: true }).fill('');
  await editor.press('Yopish');
  await expect(page.getByText("1 ta o'yin")).toBeVisible();
  await expect.poll(async () => (await teacher.api<{ total: number }>('GET', '/api/quizzes')).total).toBe(1);
});

test("muharrir faqat klaviatura bilan: savol qo'shish, belgilash, surish", async ({ room }) => {
  const teacher = await room.teacher();
  const { page } = teacher;
  await teacher.createBlankQuiz();
  await page.keyboard.type('Klaviatura?');
  const add = page.getByRole('button', { name: "Qo'shish", exact: true });
  await add.focus();
  await page.keyboard.press('Enter');
  const panel = page.getByRole('dialog', { name: "Savol qo'shish" });
  await expect(panel.getByRole('button', { name: /^Test/ })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(add).toBeFocused();
  await page.keyboard.press('Enter');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Enter');
  await expect(page.getByLabel('Savol', { exact: true })).toBeFocused();
  await page.keyboard.type('Ikkinchi?');
  await page.getByLabel("A javobi to'g'ri").focus();
  await page.keyboard.press('Space');
  await expect(page.getByLabel("A javobi to'g'ri")).toBeChecked();
  await page.getByRole('button', { name: /^Ikkinchi\?, 2-o'rin/ }).focus();
  await page.keyboard.press('ArrowUp');
  await expect(page.locator('.slide__name')).toHaveText(['Ikkinchi?', 'Klaviatura?']);
});
