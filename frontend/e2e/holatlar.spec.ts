import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { Page } from '@playwright/test';
import { expect, loseEditor, Student, test, type Classroom, type Teacher } from './play.ts';

const BACKEND_LOG = process.env.E2E_BACKEND_LOG
  ?? fileURLToPath(new URL('../node_modules/.cache/kodoyini-e2e/backend.log', import.meta.url));

/** O'yin ochilgan, o'quvchilar kirgan, 1-savol ekranda. */
async function question(room: Classroom, names: string[], tasks = ['Birinchi klass', 'Hisoblagich']): Promise<[Teacher, ...Student[]]> {
  const teacher = await room.teacher();
  await teacher.createQuiz('Sinov', tasks);
  await teacher.startGame('Sinov');
  const students = [];
  for (const name of names) students.push(await room.student(name, teacher.pin));
  await teacher.begin();
  for (const student of students) await expect(student.editor).toBeVisible();
  return [teacher, ...students];
}

const seconds = async (page: Page) => {
  const [, minutes, rest] = /(\d+):(\d+)/.exec(await page.getByRole('timer').getAttribute('aria-label') ?? '')!;
  return Number(minutes) * 60 + Number(rest);
};

test("o'quvchi sahifani yangilaydi: kodi va o'rni joyida", async ({ room }) => {
  const [teacher, sevara, jasur] = await question(room, ['Sevara', 'Jasur']) as [Teacher, Student, Student];
  await sevara.type('class Car:\n    x = 1');
  await sevara.page.reload();
  await expect(sevara.heading('Birinchi klass')).toBeVisible();
  await expect.poll(() => sevara.code()).toBe('class Car:\n    x = 1');
  // Taymer mahalliy boshlanishdan emas, serverdagi tugash vaqtidan sanaladi
  expect(Math.abs(await seconds(sevara.page) - await seconds(teacher.page))).toBeLessThanOrEqual(1);

  await sevara.type(teacher.tasks[0]!.solution);
  await sevara.send();
  await sevara.page.reload();
  await expect(sevara.heading('Javob yuborildi')).toBeVisible();
  await jasur.skip();
  await expect(sevara.heading("To'g'ri!")).toBeVisible();
  await sevara.page.reload();
  await expect(sevara.heading("To'g'ri!")).toBeVisible();
  await expect(jasur.heading("O'tkazib yubordingiz")).toBeVisible();
  // Keyingi savolda oldingi kod qolmaydi
  await teacher.press('Reytingni ochish');
  await teacher.press('Keyingi savol');
  await expect(sevara.heading('Hisoblagich')).toBeVisible();
  await expect.poll(async () => (await sevara.code()).trim()).toBe(teacher.tasks[1]!.starterCode);
  expect((await teacher.state()).host!.players).toHaveLength(2);
});

test("savol paytida internet uziladi: kod saqlanadi, javob qaytganda ketadi", async ({ room }) => {
  room.expected.push(/ERR_INTERNET_DISCONNECTED/, /WebSocket/);
  const [teacher, sevara, jasur] = await question(room, ['Sevara', 'Jasur']) as [Teacher, Student, Student];
  await sevara.type('class Car:');
  await sevara.page.context().setOffline(true);
  await expect(sevara.page.getByText('Internet uzildi. Kodingiz saqlangan')).toBeVisible();
  await sevara.type(teacher.tasks[0]!.solution);
  await expect(sevara.lint).toContainText("Namuna testdan o'tdi"); // Python internetsiz ham ishlaydi
  await sevara.press('Javobni yuborish');
  await expect(sevara.page.getByText("Javobingiz saqlandi. Internet qaytganda o'zi yuboriladi.")).toBeVisible();
  expect((await teacher.state()).host!.submitted).toBe(0);

  await sevara.page.context().setOffline(false);
  await expect(sevara.heading('Javob yuborildi')).toBeVisible();
  await expect(sevara.page.getByText('Internet uzildi')).toHaveCount(0);
  await expect(teacher.page.getByText('1 / 2 yubordi')).toBeVisible();
  // Hodisalar yana jonli keladi
  await jasur.skip();
  await expect(sevara.heading("To'g'ri!")).toBeVisible({ timeout: 3_000 });
});

test("kod muharriri yuklanmay qolsa o'quvchi oddiy maydonda yozadi va yuboradi", async ({ room }) => {
  room.expected.push(/ERR_INTERNET_DISCONNECTED/, /WebSocket/);
  const teacher = await room.teacher();
  await teacher.createQuiz('Sinov', ['Birinchi klass', 'Hisoblagich']);
  await teacher.startGame('Sinov');
  const page = await room.open({ viewport: { width: 360, height: 740 }, isMobile: true, hasTouch: true });
  const lost = await loseEditor(page);
  const sevara = new Student(page, 'Sevara');
  await sevara.join(teacher.pin);
  await teacher.begin();
  const { solution } = teacher.tasks[0]!;
  await sevara.editor.fill(solution);
  expect(lost).not.toEqual([]);
  await expect(page.locator('.editor__plain')).toBeVisible();
  await page.reload();
  await expect(sevara.editor).toHaveValue(solution);
  await expect(sevara.lint).toContainText("Namuna testdan o'tdi", { timeout: 60_000 });

  await page.context().setOffline(true);
  await expect(page.getByText('Internet uzildi. Kodingiz saqlangan')).toBeVisible();
  await sevara.editor.fill(`${solution}\n`);
  await sevara.press('Javobni yuborish');
  await expect(page.getByText("Javobingiz saqlandi. Internet qaytganda o'zi yuboriladi.")).toBeVisible();
  await page.context().setOffline(false);
  await expect(sevara.heading("To'g'ri!")).toBeVisible();
});

test("uzilgan paytda savol almashsa, qaytganda yangi savol ochiladi", async ({ room }) => {
  room.expected.push(/ERR_INTERNET_DISCONNECTED/, /WebSocket/, /409/);
  const [teacher, sevara, jasur] = await question(room, ['Sevara', 'Jasur']) as [Teacher, Student, Student];
  await sevara.type('class Car:\n    brand = "Audi"');
  await sevara.page.context().setOffline(true);
  await sevara.press('Javobni yuborish');
  await jasur.skip();
  await teacher.press('Savolni tugatish');
  await expect(teacher.page.getByText('1 tasi javob yubormadi')).toBeVisible();
  await teacher.press('Reytingni ochish');
  await teacher.press('Keyingi savol');
  await expect(jasur.heading('Hisoblagich')).toBeVisible();
  await sevara.page.context().setOffline(false);
  await expect(sevara.heading('Hisoblagich')).toBeVisible();
  await expect(sevara.page.getByRole('button', { name: 'Javobni yuborish' })).toBeEnabled();
  expect((await teacher.state()).host!.submitted).toBe(0);
});

test("WebSocket yopiq tarmoqda ham o'yin so'rovlar bilan davom etadi", async ({ room }) => {
  room.expected.push(/WebSocket/);
  const teacher = await room.teacher();
  await teacher.createQuiz('Sinov', ['Birinchi klass']);
  await teacher.startGame('Sinov');
  const page = await room.open({ viewport: { width: 360, height: 740 }, isMobile: true, hasTouch: true });
  await page.routeWebSocket('**/ws', socket => socket.close());
  await page.goto(`/?pin=${teacher.pin}`);
  const sevara = new Student(page, 'Sevara');
  await sevara.join(teacher.pin);
  await teacher.begin();
  await expect(sevara.editor).toBeVisible();
  await expect(page.locator('.offline')).toHaveCount(0);
  await sevara.type(teacher.tasks[0]!.solution);
  await sevara.send();
  await expect(sevara.heading("To'g'ri!")).toBeVisible();
});

test("o'qituvchi har bosqichda sahifani yangilaydi", async ({ room }) => {
  const [teacher, sevara] = await question(room, ['Sevara'], ['Birinchi klass']) as [Teacher, Student];
  const { page } = teacher;
  await page.reload();
  await expect(page.getByText('0 / 1 yubordi')).toBeVisible();
  await sevara.type(teacher.tasks[0]!.solution);
  await sevara.send();
  await expect(page.getByRole('group', { name: 'Namuna yechim' })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('group', { name: 'Namuna yechim' })).toBeVisible();
  await expect(page.locator('.statbar__num')).toHaveText(['1', '0', '0']);
  await teacher.press('Reytingni ochish');
  await expect(page.locator('.board__name')).toHaveText(['Sevara']);
  await page.reload();
  await expect(page.locator('.board__name')).toHaveText(['Sevara']);
  await teacher.press("G'oliblarni ko'rsatish");
  await expect(page.getByRole('heading', { name: "G'olib: Sevara" })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading', { name: "G'olib: Sevara" })).toBeVisible();
  await teacher.press("O'yinni yakunlash");
  await expect(page.getByText("Oxirgi o'yin: bugun")).toBeVisible();
});

test("o'quvchini chiqarish va xonani qulflash", async ({ room }) => {
  room.expected.push(/409/);
  const teacher = await room.teacher();
  await teacher.createQuiz('Sinov', ['Birinchi klass']);
  await teacher.startGame('Sinov');
  const otabek = await room.student('Otabek', teacher.pin);
  await teacher.page.getByRole('button', { name: /^Otabek/ }).click();
  const dialog = teacher.page.getByRole('dialog', { name: 'Otabek chiqarilsinmi?' });
  await expect(dialog.getByRole('button', { name: 'Qoldirish' })).toBeFocused();
  await teacher.page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(teacher.page.getByRole('button', { name: /^Otabek/ })).toBeFocused();
  await teacher.page.keyboard.press('Enter');
  await dialog.getByRole('button', { name: 'Chiqarish', exact: true }).click();
  await expect(otabek.heading("Siz o'yindan chiqarildingiz")).toBeVisible();
  await expect(teacher.page.getByRole('heading', { name: 'Hali hech kim kirmadi' })).toBeVisible();

  await teacher.press('Xonani qulflash');
  await expect(teacher.page.getByText("Xona qulflangan, yangi o'quvchi kira olmaydi")).toBeVisible();
  await otabek.press('Qayta kirish');
  await otabek.page.getByLabel('PIN kod').pressSequentially(teacher.pin);
  await otabek.press('Davom etish');
  // Taxallus yozilmasdan oldin ham sababi aytiladi
  await expect(otabek.page.getByText("Xona qulflangan. O'qituvchidan ochishni so'rang.")).toBeVisible();
  await otabek.press('Tasodifiy taxallus');
  await otabek.press('Kirish');
  await expect(otabek.page.getByText("Xona qulflangan. O'qituvchidan ochishni so'rang.")).toBeVisible();
  await teacher.press('Qulfni ochish');
  await expect(teacher.page.getByRole('button', { name: 'Xonani qulflash' })).toBeVisible();
  await otabek.press('Yana urinish');
  await expect(otabek.heading("O'qituvchi boshlashini kuting")).toBeVisible();

  await teacher.press('Bekor qilish');
  await teacher.page.getByRole('dialog').getByRole('button', { name: "O'yinni bekor qilish" }).click();
  await expect(teacher.page.getByRole('heading', { name: "O'yinlarim" })).toBeVisible();
  await expect(otabek.heading("O'yin yopildi")).toBeVisible();
});

test("o'qituvchi vaqtni tugatsa yozilgan kod o'zi ketadi, tegilmagan kod ketmaydi", async ({ room }) => {
  const [teacher, sevara, jasur] = await question(room, ['Sevara', 'Jasur']) as [Teacher, Student, Student];
  await sevara.type(teacher.tasks[0]!.solution);
  await teacher.press('Savolni tugatish');
  await expect(sevara.heading("To'g'ri!")).toBeVisible();
  await expect(jasur.heading("Javob yo'q")).toBeVisible();
  await expect(teacher.page.locator('.statbar__num')).toHaveText(['1', '0', '1']);
});

test("soat tugaganda yozilgan kod o'zi ketadi", async ({ room }) => {
  const teacher = await room.teacher();
  const quiz = await teacher.api<{ id: string }>('POST', '/api/quizzes', { title: 'Qisqa' });
  await teacher.api('POST', `/api/quizzes/${quiz.id}/tasks`, {
    title: 'Tez savol', statement: 'x ga 5 bering.', starterCode: 'x = 0', sampleCheck: 'print(x)', sampleOutput: '5', solution: 'x = 5', timeLimitSeconds: 20,
  });
  await teacher.page.reload();
  await teacher.startGame('Qisqa');
  const sevara = await room.student('Sevara', teacher.pin);
  const jasur = await room.student('Jasur', teacher.pin);
  await teacher.begin();
  await sevara.type('x = 5');
  await jasur.type('x = 6');
  await expect(sevara.page.getByText('Shoshiling')).toBeVisible({ timeout: 20_000 });
  await expect(teacher.page.getByText('Oxirgi soniyalar, javobni yuboring')).toBeVisible();
  await expect(sevara.heading("To'g'ri!")).toBeVisible({ timeout: 25_000 });
  await expect(jasur.heading('Xato')).toBeVisible();
});

test("savol yopilgandan keyin kirgan o'quvchi keyingi savolni kutadi", async ({ room }) => {
  const [teacher, sevara] = await question(room, ['Sevara']) as [Teacher, Student];
  await sevara.skip();
  await expect(teacher.page.getByRole('group', { name: 'Namuna yechim' })).toBeVisible();
  const jasur = await room.student('Jasur', teacher.pin);
  await expect(jasur.heading('Keyingi savolni kuting')).toBeVisible();
  await teacher.press('Reytingni ochish');
  await teacher.press('Keyingi savol');
  await expect(jasur.editor).toBeVisible();
});

test("cheksiz sikl telefonni qotirmaydi", async ({ room }) => {
  const [, sevara] = await question(room, ['Sevara']) as [Teacher, Student];
  await sevara.type('while True:\n    pass');
  await expect(sevara.lint).toContainText("Cheksiz sikl yo'qmi?", { timeout: 30_000 });
  // C kodida ishlaydigan amalni Python ichidagi cheklov to'xtata olmaydi, worker qayta yoqiladi
  await sevara.type('x = sum(range(10**12))');
  await expect(sevara.lint).toContainText("Cheksiz sikl yo'qmi?", { timeout: 30_000 });
  await sevara.type('class Car:\n    brand = "BMW"');
  await expect(sevara.lint).toContainText("Namuna testdan o'tdi", { timeout: 60_000 });
});

test("telefon klaviaturasi ustidagi belgilar qatori", async ({ room }) => {
  const [, sevara] = await question(room, ['Sevara']) as [Teacher, Student];
  await sevara.type('print');
  await sevara.page.evaluate(() => {
    const height = visualViewport!.height - 300;
    Object.defineProperty(visualViewport, 'height', { get: () => height, configurable: true });
    visualViewport!.dispatchEvent(new Event('resize'));
  });
  const keys = sevara.page.getByRole('group', { name: 'Belgilar qatori' });
  await expect(keys).toBeVisible();
  const box = (await keys.boundingBox())!;
  expect(box.y + box.height).toBeLessThanOrEqual(440);
  for (const name of ['Ochuvchi qavs', "Qo'shtirnoq", 'Teng', 'Ikki nuqta']) await keys.getByRole('button', { name }).tap();
  await expect.poll(() => sevara.code()).toBe('print("=:")');
  await expect(sevara.editor).toBeFocused();
});

test("PIN sahifasi muharrir va Pythonni yuklamaydi, xatolar tushunarli", async ({ room }) => {
  room.expected.push(/404/, /409/);
  const page = await room.open({ viewport: { width: 360, height: 740 }, isMobile: true, hasTouch: true });
  const loaded: string[] = [];
  page.on('request', request => loaded.push(request.url()));
  await page.goto('/');
  await page.getByLabel('PIN kod').pressSequentially('100000');
  await expect(page.getByLabel('PIN kod')).toHaveValue('100 000');
  await page.getByRole('button', { name: 'Davom etish' }).click();
  // Taxallus so'ralmasdan, shu yerning o'zida
  await expect(page.getByText('Bunday PIN topilmadi. Proyektordan qayta qarang.')).toBeVisible();
  await expect(page.getByLabel('Taxallus')).toHaveCount(0);
  await expect(page.getByLabel('PIN kod')).toHaveValue('100 000');
  // Eskirgan QR havolasida PIN taxallus bilan birga tekshiriladi
  await page.goto('/?pin=100000');
  await page.getByLabel('Taxallus').fill('Sevara');
  await page.getByRole('button', { name: 'Kirish' }).click();
  await expect(page.getByText('Bunday PIN topilmadi. Proyektordan qayta qarang.')).toBeVisible();
  expect(loaded.filter(url => /pyodide|CodeEditor|GamePage|TeacherApp|worker/.test(url))).toEqual([]);

  const teacher = await room.teacher();
  await teacher.createQuiz('Sinov', ['Birinchi klass']);
  await teacher.startGame('Sinov');
  await room.student('Sevara', teacher.pin);
  await page.goto(`/?pin=${teacher.pin}`);
  await page.getByLabel('Taxallus').fill('sevara');
  await page.getByRole('button', { name: 'Kirish' }).click();
  await expect(page.getByText('Bu taxallus band. Boshqasini yozing, masalan sevara 2.')).toBeVisible();
});

test("parolni tiklash va ikki oynada bir vaqtda yangilash", async ({ room }) => {
  room.expected.push(/401/);
  const teacher = await room.teacher();
  const { page } = teacher;
  await teacher.signOut();
  await page.getByRole('button', { name: 'Parolni unutdim' }).click();
  // Kirish sahifasida ham "Email" bor: yangi sahifa chizilmasdan yozilsa, yozuv eskisida qolib ketadi
  await expect(page.getByRole('heading', { name: 'Parolni tiklash' })).toBeVisible();
  await page.getByLabel('Email').fill(teacher.email);
  await page.getByRole('button', { name: 'Havolani yuborish' }).click();
  await expect(page.getByText('havola yuborildi')).toBeVisible();
  const links = () => readFileSync(BACKEND_LOG, 'utf8').match(/\/parol-tiklash#token=\S+/g) ?? [];
  // Boshqa testlar parol tiklamaydi: oxirgi havola shu emailniki
  await expect.poll(() => links().length).toBeGreaterThan(0);
  await page.goto(links().at(-1)!);
  await page.getByLabel('Yangi parol', { exact: true }).fill('qisqa');
  await page.getByLabel('Parolni takrorlang').fill('qisqa');
  await page.getByRole('button', { name: 'Parolni saqlash' }).click();
  await expect(page.getByText('Kamida 10 ta belgi kerak')).toBeVisible();
  const password = crypto.randomUUID();
  await page.getByLabel('Yangi parol', { exact: true }).fill(password);
  await page.getByLabel('Parolni takrorlang').fill(password);
  await page.getByRole('button', { name: 'Parolni saqlash' }).click();
  await expect(page.getByText('Yangi parol bilan kiring.')).toBeVisible();

  await page.getByLabel('Email').fill(teacher.email);
  await page.getByLabel('Parol', { exact: true }).fill(teacher.password);
  await page.getByRole('button', { name: 'Kirish' }).click();
  await expect(page.getByText("Email yoki parol noto'g'ri.")).toBeVisible();
  await page.getByLabel('Parol', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Kirish' }).click();
  await expect(page.getByRole('heading', { name: "O'yinlarim" })).toBeVisible();

  // Refresh token bir martalik: ikki oyna bir vaqtda yangilasa ham hech biri chiqib ketmasin
  const second = await page.context().newPage();
  await second.goto('/oqituvchi');
  for (let i = 0; i < 5; i++) {
    await Promise.all([page.reload(), second.reload()]);
    await expect(page.getByRole('heading', { name: "O'yinlarim" })).toBeVisible();
    await expect(second.getByRole('heading', { name: "O'yinlarim" })).toBeVisible();
  }
  // Yangilash tugamasdan yana yangilash: token yuborilgan zahoti, javobi kelmasdan, sahifa besh marta qayta ochiladi.
  // Buni sahifaning o'zi qiladi: page.reload() oldingi o'tish paytiga to'g'ri kelsa, Chromium uni rad etadi.
  await page.addInitScript(() => {
    const left = Number(sessionStorage.getItem('sinov:yangilash'));
    if (!left) return;
    const send = window.fetch;
    window.fetch = (url, options) => {
      const response = send(url, options);
      if (String(url).endsWith('/api/auth/refresh')) {
        sessionStorage.setItem('sinov:yangilash', String(left - 1));
        location.reload();
      }
      return response;
    };
  });
  let refreshes = 0;
  page.on('request', request => { if (request.url().endsWith('/api/auth/refresh')) refreshes++; });
  await page.evaluate(() => {
    sessionStorage.setItem('sinov:yangilash', '5');
    setTimeout(() => location.reload());
  });
  await expect.poll(() => refreshes).toBe(6);
  await expect(page.getByRole('heading', { name: "O'yinlarim" })).toBeVisible();
});

test("QR havolasidagi kod bilan kiriladi, eskirgan kodda PIN ning o'zi yetadi", async ({ room }) => {
  const teacher = await room.teacher();
  await teacher.createQuiz('Sinov', ['Birinchi klass']);
  await teacher.startGame('Sinov');
  const { host } = await teacher.state();
  // Lobbidagi manzil backenddagi PUBLIC_URL dan
  expect(host!.joinAddress).toBe(new URL(teacher.page.url()).origin);
  await expect(teacher.page.locator('.lobby__url')).toHaveText(new URL(host!.joinAddress!).host);
  for (const [name, code] of [['Sevara', host!.joinCode!], ['Jasur', 'eskirgan']] as const) {
    const page = await room.open({ viewport: { width: 360, height: 740 }, isMobile: true, hasTouch: true });
    const sent = page.waitForRequest('**/api/games/join');
    await page.goto(`/?pin=${teacher.pin}&kod=${code}`);
    await page.getByLabel('Taxallus').fill(name);
    await page.getByRole('button', { name: 'Kirish' }).click();
    expect((await sent).postDataJSON()).toEqual({ pin: teacher.pin, nickname: name, code });
    await expect(page.getByText(name, { exact: true })).toBeVisible();
  }
});

test("o'yin paytida soxta ismlar ro'yxatdan chiqariladi, savol ularni kutmaydi", async ({ room }) => {
  room.expected.push(/409/);
  const [teacher, sevara, soxta] = await question(room, ['Sevara', 'Soxta 1']) as [Teacher, Student, Student];
  const { page } = teacher;
  for (const nickname of ['Soxta 2', 'Soxta 3']) {
    expect((await page.request.post('/api/games/join', { data: { pin: teacher.pin, nickname } })).status()).toBe(201);
  }
  await teacher.press("Ro'yxat");
  const dialog = page.getByRole('dialog', { name: "O'quvchilar: 4" });
  await expect(dialog.getByText('Soxta 3')).toBeVisible();
  await expect(dialog.getByText('Uzilgan')).toHaveCount(2);
  await dialog.getByRole('button', { name: 'Xonani qulflash' }).click();
  await expect(dialog.getByText("Xona qulflangan: yangi o'quvchi kira olmaydi.")).toBeVisible();
  expect((await page.request.post('/api/games/join', { data: { pin: teacher.pin, nickname: 'Soxta 4' } })).status()).toBe(409);

  await dialog.getByRole('button', { name: 'Soxta 2: chiqarish' }).click();
  await page.getByRole('dialog', { name: 'Soxta 2 chiqarilsinmi?' }).getByRole('button', { name: 'Chiqarish' }).click();
  await expect(page.getByRole('dialog', { name: "O'quvchilar: 3" })).toBeVisible();

  await sevara.type(teacher.tasks[0]!.solution);
  await sevara.send();
  await expect(sevara.heading('Javob yuborildi')).toBeVisible(); // hali ikki soxta ism kutilmoqda
  const list = page.getByRole('dialog', { name: "O'quvchilar: 3" });
  await list.getByRole('checkbox', { name: 'Soxta 1' }).check();
  await list.getByRole('checkbox', { name: /Soxta 3/ }).check();
  await list.getByRole('button', { name: 'Chiqarish (2)' }).click();
  await page.getByRole('dialog', { name: "2 o'quvchi chiqarilsinmi?" }).getByRole('button', { name: 'Chiqarish' }).click();

  await expect(soxta.heading("Siz o'yindan chiqarildingiz")).toBeVisible();
  await expect(sevara.heading("To'g'ri!")).toBeVisible();
  // Bosqich almashsa ham ro'yxat ochiq qoladi, natija va reytingda ham ochiladi
  await expect(page.getByRole('dialog', { name: "O'quvchilar: 1" })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('.statbar__num')).toHaveText(['1', '0', '0']);
  await teacher.press("Ro'yxat");
  await page.getByRole('button', { name: 'Yopish' }).click();
  await teacher.press('Reytingni ochish');
  await expect(page.locator('.board__name')).toHaveText(['Sevara']);
  await teacher.press("Ro'yxat");
  await expect(page.getByRole('dialog', { name: "O'quvchilar: 1" })).toBeVisible();
});

test("tekshiruvchi ishlamasa lobbida ko'rinadi va boshlashdan oldin ogohlantiradi", async ({ room }) => {
  const teacher = await room.teacher();
  const { page } = teacher;
  await teacher.createQuiz('Sinov', ['Birinchi klass']);
  let working = false;
  await page.route('**/api/games/*/state', async route => {
    const response = await route.fetch();
    const body = await response.json() as { host: object };
    await route.fulfill({ response, json: { ...body, host: { ...body.host, judgeWorking: working } } });
  });
  await teacher.startGame('Sinov');
  await room.student('Sevara', teacher.pin);
  await expect(page.getByText('Kod tekshiruvchi ishlamayapti')).toBeVisible();
  await teacher.press("O'yinni boshlash");
  const dialog = page.getByRole('dialog', { name: 'Kod tekshiruvchi ishlamayapti' });
  await expect(dialog.getByText('ularga 0 ball beriladi, faqat seriya saqlanadi')).toBeVisible();
  await dialog.getByRole('button', { name: 'Kutish' }).click();
  expect((await teacher.state()).status).toBe('LOBBY');
  working = true;
  await expect(page.getByText('Tekshiruvchi ishlayapti')).toBeVisible({ timeout: 15_000 });
  await teacher.begin();
});

test("hisobot o'chiriladi, savollar qoladi", async ({ room }) => {
  const [teacher, sevara] = await question(room, ['Sevara'], ['Birinchi klass']) as [Teacher, Student];
  const { page } = teacher;
  await sevara.skip();
  await expect(page.getByText('1 tasi')).toHaveCount(0);
  await teacher.press('Reytingni ochish');
  await teacher.press("G'oliblarni ko'rsatish");
  await teacher.press("Hisobotni ko'rish");
  await expect(page.getByRole('heading', { name: 'Hisobot: Sinov' })).toBeVisible();
  const path = page.url();
  await teacher.press("Hisobotni o'chirish");
  const dialog = page.getByRole('dialog', { name: "Hisobot o'chirilsinmi?" });
  await expect(dialog.getByRole('button', { name: 'Qoldirish' })).toBeFocused();
  await dialog.getByRole('button', { name: 'Qoldirish' }).click();
  await expect(page.getByRole('heading', { name: 'Hisobot: Sinov' })).toBeVisible();
  await teacher.press("Hisobotni o'chirish");
  await dialog.getByRole('button', { name: "O'chirish", exact: true }).click();
  await expect(page.getByRole('heading', { name: "Hali hisobot yo'q" })).toBeVisible();
  room.expected.push(/404/);
  await page.goto(path);
  await expect(page.getByRole('heading', { name: 'Hisobot topilmadi' })).toBeVisible();
  await page.goto('/oqituvchi');
  await expect(page.getByRole('button', { name: 'Boshlash: Sinov' })).toBeEnabled();
});
