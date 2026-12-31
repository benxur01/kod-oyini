import { fileURLToPath } from 'node:url';
import type { Page } from '@playwright/test';
import { expect, test } from './play.ts';

const FOLDER = fileURLToPath(new URL('./natija/', import.meta.url));
const SIZES = [[360, 740], [768, 1024], [1280, 800], [1920, 1080]] as const;

/** Asosiy ekranlarning suratlari e2e/natija/ ga: dizayn bilan solishtirish uchun. Yo'l-yo'lakay sahifa kengayib ketmasligini tekshiradi. */
async function shoot(page: Page, name: string, sizes: readonly (readonly [number, number])[] = SIZES, whole = false) {
  await expect(page.getByText('Ochilmoqda', { exact: true })).toHaveCount(0);
  const original = page.viewportSize()!;
  for (const [width, height] of sizes) {
    await page.setViewportSize({ width, height });
    await page.evaluate(() => document.fonts.ready);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect.soft(overflow, `${name}, ${width}px: gorizontal aylantirish`).toBeLessThanOrEqual(0);
    // Butun sahifa: oyna cho'ziladi, pastdagi panel sahifa o'rtasida qolib ketmaydi
    if (whole) await page.setViewportSize({ width, height: Math.max(height, await page.evaluate(() => document.documentElement.scrollHeight)) });
    await page.screenshot({ path: `${FOLDER}${name}-${width}.png`, animations: 'disabled', caret: 'initial' });
  }
  await page.setViewportSize(original);
}

test('katta sinf lobbisi', async ({ room }) => {
  const teacher = await room.teacher();
  await teacher.createQuiz('Sinov', ['Birinchi klass']);
  await teacher.startGame('Sinov');
  const names = Array.from({ length: 40 }, (_, i) => `O'quvchi ${i + 1}`);
  for (const nickname of names) {
    const response = await teacher.page.request.post('/api/games/join', { data: { pin: teacher.pin, nickname } });
    expect(response.status()).toBe(201);
  }
  await expect(teacher.page.getByRole('heading', { name: "40 o'quvchi kirdi" })).toBeVisible();
  await expect(teacher.page.getByText('Python hali yuklanmoqda')).toBeVisible();
  await shoot(teacher.page, 'oqituvchi-lobbi-kop');
  await teacher.page.route('**/api/games/*/state', async route => {
    const response = await route.fetch();
    const body = await response.json() as { host: object };
    await route.fulfill({ response, json: { ...body, locked: true, host: { ...body.host, judgeWorking: false } } });
  });
  await expect(teacher.page.getByText('Kod tekshiruvchi ishlamayapti')).toBeVisible({ timeout: 15_000 });
  await shoot(teacher.page, 'oqituvchi-lobbi-tekshiruvchisiz');
  await teacher.press("O'yinni boshlash");
  await shoot(teacher.page, 'oqituvchi-lobbi-ogohlantirish');
  await teacher.press('Kutish');

  // PIN tasodifiy, raqamlarning eni har xil: eng kenglari bilan ham sahifa kengaymasin
  for (const pin of ['000 000', '444 444', '888 888']) {
    await teacher.page.locator('.pin__code').evaluate((element, text) => { element.textContent = text; }, pin);
    for (const [width, height] of SIZES) {
      await teacher.page.setViewportSize({ width, height });
      const box = await teacher.page.locator('.pin__code').evaluate(element => {
        const range = document.createRange();
        range.selectNodeContents(element);
        const { left, right } = element.parentElement!.getBoundingClientRect();
        const text = range.getBoundingClientRect();
        return { inside: text.left > left && text.right < right, page: document.documentElement.scrollWidth - innerWidth };
      });
      expect.soft(box, `${pin}, ${width}px`).toEqual({ inside: true, page: 0 });
    }
  }
});

/** 60 kishilik xona to'lgan: ro'yxat o'z ichida aylanadi, tugmalar ko'rinib turadi. */
test("to'la xonada o'yin paytidagi ro'yxat", async ({ room }) => {
  const teacher = await room.teacher();
  const { page } = teacher;
  await teacher.createQuiz('Sinov', ['Birinchi klass']);
  await teacher.startGame('Sinov');
  for (let i = 0; i < 60; i++) {
    const nickname = i % 9 ? `O'quvchi ${i + 1}` : `Uzun taxallusli ${i}`;
    expect((await page.request.post('/api/games/join', { data: { pin: teacher.pin, nickname } })).status()).toBe(201);
  }
  await expect(page.getByRole('heading', { name: "60 o'quvchi kirdi" })).toBeVisible();
  await teacher.begin();
  await teacher.press("Ro'yxat");
  await page.getByRole('checkbox', { name: 'Hammasi' }).check();
  await shoot(page, 'oqituvchi-royxat-60');
  await expect(page.getByRole('button', { name: 'Chiqarish (60)' })).toBeInViewport();
});

test('ekranlar suratlari', async ({ room }) => {
  test.setTimeout(240_000);
  const guest = await room.open({ viewport: { width: 1280, height: 800 } });
  await guest.goto('/oqituvchi/kirish');
  await shoot(guest, 'oqituvchi-kirish');
  await guest.goto('/oqituvchi/royxat');
  await shoot(guest, 'oqituvchi-royxat');
  await guest.goto('/oqituvchi/parol');
  await shoot(guest, 'oqituvchi-parol');
  await guest.goto('/');
  await shoot(guest, 'oquvchi-pin');
  await guest.goto('/kashf-etish');
  await expect(guest.getByRole('heading', { name: 'Class va Object' })).toBeVisible();
  await shoot(guest, 'sayt-kashf-etish');
  await guest.goto('/organish');
  await shoot(guest, 'sayt-organish');
  await guest.goto('/?pin=482913');
  await shoot(guest, 'oquvchi-taxallus');

  const teacher = await room.teacher();
  const { page } = teacher;
  await shoot(page, 'oqituvchi-kutubxona-bosh');
  await page.getByRole('link', { name: 'Yaratish' }).click();
  await shoot(page, 'oqituvchi-yangi-oyin');
  await page.getByRole('button', { name: 'Tayyor savollardan' }).click();
  await page.getByRole('checkbox', { name: 'Hisoblagich', exact: true }).check();
  await shoot(page, 'oqituvchi-yangi-tayyordan');
  await page.keyboard.press('Escape');
  await teacher.createQuiz('Class va object', ['Birinchi klass']);
  await teacher.createQuiz('Klass metodlari', ['Bank hisobi', 'Hisoblagich']);
  await shoot(page, 'oqituvchi-kutubxona');

  await teacher.startGame('Klass metodlari');
  await shoot(page, 'oqituvchi-lobbi-bosh');
  const names = ['Madina', 'Jasur', 'Sevara', 'Bekzod', 'Nilufar', 'Otabek'];
  const [madina, jasur, sevara, ...others] = await Promise.all(names.map(name => room.student(name, teacher.pin)));
  await expect(madina!.page.getByText('Python tayyor')).toBeVisible({ timeout: 60_000 });
  await expect(page.getByRole('heading', { name: "6 o'quvchi kirdi" })).toBeVisible();
  await shoot(page, 'oqituvchi-lobbi');
  await shoot(madina!.page, 'oquvchi-kutish');

  await teacher.press("O'yinni boshlash");
  await expect(page.getByRole('heading', { name: 'Tayyorlaning' })).toBeVisible();
  await Promise.all([
    shoot(page, 'oqituvchi-tayyorlanish', [[1920, 1080]]), shoot(madina!.page, 'oquvchi-tayyorlanish', [[360, 740]]),
  ]);

  await expect(madina!.editor).toBeVisible();
  await madina!.type('class Counter:\n    def __init__(self)\n        self.value = 0');
  await expect(madina!.lint).toContainText('2-qatorda xato');
  await shoot(madina!.page, 'oquvchi-kod-xato');
  await madina!.type(teacher.tasks[0]!.solution);
  await madina!.press("Sinab ko'rish");
  await expect(madina!.page.getByText("Natija to'g'ri.")).toBeVisible();
  await shoot(madina!.page, 'oquvchi-kod-togri');
  await madina!.press("O'tkazib yuborish");
  await shoot(madina!.page, 'oquvchi-otkazish');
  await madina!.press('Yozishda davom etish');
  await madina!.send();
  await shoot(madina!.page, 'oquvchi-yuborildi');

  await jasur!.type(`${teacher.tasks[0]!.solution} # qisman`);
  await jasur!.send();
  await sevara!.type('class Counter:\n    value = 0');
  await sevara!.send();
  await others[0]!.skip();
  await expect(page.getByText('4 / 6 yubordi')).toBeVisible();
  await shoot(page, 'oqituvchi-savol');
  await teacher.press("Ro'yxat");
  await page.getByRole('checkbox', { name: 'Otabek' }).check();
  await page.getByRole('checkbox', { name: 'Bekzod' }).check();
  await shoot(page, 'oqituvchi-royxat-oyna');
  await page.getByRole('button', { name: 'Chiqarish (2)' }).click();
  await shoot(page, 'oqituvchi-royxat-savol');
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await teacher.press('Savolni tugatish');
  await expect(page.locator('.statbar__num')).toHaveText(['1', '2', '3']);
  await shoot(page, 'oqituvchi-natija');
  await shoot(madina!.page, 'oquvchi-natija-togri');
  await shoot(sevara!.page, 'oquvchi-natija-xato');
  await shoot(others[0]!.page, 'oquvchi-natija-otkazildi');
  await shoot(others[1]!.page, 'oquvchi-natija-javob-yoq');
  await teacher.press("O'quvchilar kodi");
  await page.getByRole('button', { name: /^Madina/ }).click();
  await shoot(page, 'oqituvchi-kodlar');

  await teacher.press('Reytingni ochish');
  await expect(page.locator('.board__row')).toHaveCount(5);
  await page.waitForFunction(() => document.querySelector('.board__row.is-moving'));
  await shoot(page, 'oqituvchi-reyting');
  await teacher.press("O'yinni yakunlash");
  await page.getByRole('dialog').getByRole('button', { name: "O'yinni yakunlash" }).click();
  await expect(page.getByRole('button', { name: "2-o'rinni ochish" })).toBeVisible();
  await shoot(page, 'oqituvchi-shohsupa-3');
  await teacher.press("2-o'rinni ochish");
  await teacher.press("G'olibni ochish");
  await expect(page.locator('.rest__item')).toHaveCount(3);
  await shoot(page, 'oqituvchi-shohsupa');
  await teacher.press("Hisobotni ko'rish");
  await expect(page.getByRole('heading', { name: 'Hisobot: Klass metodlari' })).toBeVisible();
  await shoot(page, 'oqituvchi-hisobot-umumiy');
  await page.getByRole('tab', { name: 'Ishtirokchilar' }).click();
  await shoot(page, 'oqituvchi-hisobot-oquvchilar');
  await teacher.press("Hisobotni o'chirish");
  await shoot(page, 'oqituvchi-hisobot-ochirish');
  await page.keyboard.press('Escape');
  await page.getByRole('tab', { name: 'Savollar' }).click();
  await shoot(page, 'oqituvchi-hisobot-savollar');
  await page.getByRole('link', { name: 'Hisobotlar' }).click();
  await expect(page.locator('.reportrow')).toHaveCount(1);
  await shoot(page, 'oqituvchi-hisobotlar');
  await shoot(madina!.page, 'oquvchi-yakun');
  await shoot(sevara!.page, 'oquvchi-yakun-0');
});

test('muharrir suratlari', async ({ room }) => {
  room.expected.push(/409/);
  const teacher = await room.teacher();
  const { page } = teacher;
  await page.goto('/oqituvchi/hisobotlar');
  await expect(page.getByRole('heading', { name: "Hali hisobot yo'q" })).toBeVisible();
  await shoot(page, 'oqituvchi-hisobotlar-bosh');
  await page.goto('/oqituvchi');
  await teacher.createQuiz('Klass metodlari', ['Birinchi klass', 'Hisoblagich', 'Bank hisobi', '@classmethod', 'Konstruktor']);
  const editor = await teacher.openEditor('Klass metodlari');
  await editor.open('Bank hisobi');
  await expect(page.locator('.cm-line').first()).toBeVisible();
  await editor.saved();
  await shoot(page, 'oqituvchi-muharrir');
  const bank = teacher.tasks.find(task => task.title === 'Bank hisobi')!;
  await editor.code('Yechim', `${bank.solution} # qisman`);
  await editor.press('Yechimni tekshirish');
  await expect(page.locator('.checked__test')).toHaveCount(1 + bank.hiddenTests.length);
  await editor.saved();
  await shoot(page, 'oqituvchi-muharrir-xato');

  await teacher.api('PUT', `/api/quizzes/${editor.quizId}/tasks/${bank.id}`, { ...bank, version: 1, title: 'Boshqa nom' });
  await page.getByLabel('Savol nomi').fill('a'.repeat(90));
  await expect(page.getByText(/hozir 90 ta/)).toBeVisible();
  await shoot(page, 'oqituvchi-muharrir-chegara');
  await page.getByLabel('Savol nomi').fill('Bank');
  await expect(page.getByText("Bu savol boshqa oynada o'zgartirilgan")).toBeVisible();
  await shoot(page, 'oqituvchi-muharrir-ziddiyat');
  await editor.press('Boshqa oynadagisini ochish');
  await editor.press("Qo'shish");
  await page.getByRole('tab', { name: 'Tayyor topshiriqlar' }).click();
  await page.getByRole('checkbox', { name: 'Bank hisobi', exact: true }).check();
  await shoot(page, 'oqituvchi-muharrir-tayyor');
  await page.keyboard.press('Escape');

  await editor.start();
  await teacher.readPin();
  await page.goto('/oqituvchi');
  await expect(page.getByText("Davom etayotgan o'yin")).toBeVisible();
  await shoot(page, 'oqituvchi-kutubxona-davom');
});

const PROJECTOR = [[1280, 720], [1920, 1080]] as const;
const PHONES = [[375, 812], [320, 568]] as const;
const LONG = "Kod ishga tushganda ekranga nima chiqadi? Diqqat bilan o'qing: sinfda ikkita metod bor, ulardan biri ro'yxatni o'zgartiradi, ikkinchisi esa yangi ro'yxat qaytaradi. Obyekt yaratilgandan keyin avval birinchi, so'ng ikkinchi metod chaqirilgan va natija chop etilgan, xato bo'lsa, sababini ayting.";
const CODE = "class Savat:\n    def __init__(self):\n        self.narsalar = []\n\n    def qosh(self, nom):\n        self.narsalar.append(nom)\n        return self\n\nsavat = Savat()\nsavat.qosh('olma').qosh('nok')\nprint(len(savat.narsalar))\nprint(savat.narsalar[-1])";
const ANSWERS = [
  "2 va nok chiqadi, chunki qosh metodi har safar self ni qaytaradi va ro'yxat oxiridagi element nok bo'ladi",
  "Xato chiqadi, chunki qosh metodini ketma-ket chaqirib bo'lmaydi: birinchi chaqiruv None qaytaradi",
  "1 va olma chiqadi, chunki ikkinchi chaqiruv yangi savat obyektini yaratadi va eskisi o'zgarmaydi",
  "2 va olma chiqadi, chunki manfiy indeks ro'yxatning boshidan sanaydi va birinchi element olinadi",
];
const choice = (statement: string, answers: string[], correct: number, over: object = {}) =>
  ({ type: 'QUIZ', statement, answers: answers.map((text, i) => ({ text, correct: i === correct })), timeLimitSeconds: 120, ...over });

/** Proyektorda savol aylantirmasdan to'liq ko'rinishi shart: orqa qatordagi o'quvchi aylantira olmaydi. */
async function shootStage(page: Page, name: string) {
  for (const [width, height] of PROJECTOR) {
    await page.setViewportSize({ width, height });
    await page.evaluate(() => document.fonts.ready);
    const extra = await page.evaluate(() => document.documentElement.scrollHeight - innerHeight);
    expect.soft(extra, `${name}, ${width}x${height}: vertikal aylantirish`).toBeLessThanOrEqual(0);
    const clipped = await page.locator('.answer__text, .cq__matn, .intro__matn').evaluateAll(items => items.filter(item => item.scrollWidth > item.clientWidth + 1).length);
    expect.soft(clipped, `${name}, ${width}: kesilgan matn`).toBe(0);
  }
  await shoot(page, name, PROJECTOR);
}

test('test savoli suratlari: proyektor va telefon', async ({ room }) => {
  test.setTimeout(240_000);
  const teacher = await room.teacher();
  const { page } = teacher;
  await teacher.createQuiz('Testlar', [], [
    choice('Python da bo\'sh ro\'yxat qanday yaratiladi?', ['[]', '{}', '()', 'list'], 0),
    choice(LONG, ANSWERS, 0, { codeBlock: CODE, points: 'DOUBLE' }),
    choice('Bu kod nima chiqaradi?', ['2', '3', 'Xato', '[1, 2]'], 1, { codeBlock: 'x = [1, 2]\nx.append(3)\nprint(len(x))' }),
    { type: 'TRUE_FALSE', statement: "Python da ro'yxatni o'zgartirsa bo'ladi.", answers: [{ text: 'a', correct: true }, { text: 'b', correct: false }], timeLimitSeconds: 60, points: 'NONE' },
  ]);
  await teacher.startGame('Testlar');
  const [madina, jasur, sevara] = await Promise.all(['Madina', 'Jasur', 'Sevara'].map(name => room.student(name, teacher.pin)));
  for (let i = 0; i < 9; i++) await page.request.post('/api/games/join', { data: { pin: teacher.pin, nickname: `O'quvchi ${i + 1}` } });
  await expect(page.getByRole('heading', { name: "12 o'quvchi kirdi" })).toBeVisible();
  await shootStage(page, 'test-lobbi');
  await shoot(madina!.page, 'test-telefon-kutish', PHONES);
  const names = ['qisqa', 'uzun-kod', 'kod', 'togri-notogri'];
  for (const [i, name] of names.entries()) {
    await teacher.press(i ? 'Keyingi savol' : "O'yinni boshlash");
    await expect(page.locator('.intro__matn')).toBeVisible();
    await expect(madina!.page.locator('.tanlov__kirish')).toBeVisible();
    await Promise.all([shoot(page, `test-kirish-${name}`, [PROJECTOR[i % 2]!]), shoot(madina!.page, `test-telefon-kirish-${name}`, [PHONES[i % 2]!])]);
    await expect(page.locator('.answers')).toBeVisible();
    await expect(madina!.answer('A')).toBeVisible();
    await jasur!.choose(i === 1 ? 'B' : 'A');
    await expect(page.locator('.dial--son .dial__num')).toHaveText('1');
    await shootStage(page, `test-savol-${name}`);
    await shoot(madina!.page, `test-telefon-${name}`, PHONES);
    await madina!.choose(i === 2 ? 'B' : 'A');
    if (!i) await shoot(madina!.page, 'test-telefon-yuborildi', PHONES);
    await teacher.press('Savolni tugatish');
    await expect(page.locator('.bars')).toBeVisible();
    await shootStage(page, `test-natija-${name}`);
    await expect(madina!.heading("To'g'ri!")).toBeVisible();
    await shoot(madina!.page, `test-telefon-togri-${name}`, PHONES);
    if (i === 1 || i === 2) await shoot(jasur!.page, `test-telefon-xato-${name}`, PHONES);
    if (!i) await shoot(sevara!.page, 'test-telefon-javobsiz', PHONES);
    await teacher.press('Reytingni ochish');
    await expect(page.locator('.board__row').first()).toBeVisible();
    if (i === 1) await shootStage(page, 'test-reyting');
  }
  await teacher.press("G'oliblarni ko'rsatish");
  await shootStage(page, 'test-shohsupa-3');
  await teacher.press("2-o'rinni ochish");
  await teacher.press("G'olibni ochish");
  await shootStage(page, 'test-shohsupa');
  await teacher.press("Hisobotni ko'rish");
  await page.getByRole('tab', { name: 'Savollar' }).click();
  await shoot(page, 'test-hisobot-savollar');
});

test('yangi muharrir suratlari', async ({ room }) => {
  const teacher = await room.teacher();
  const { page } = teacher;
  const editor = await teacher.createBlankQuiz();
  await shoot(page, 'muharrir-test-bosh');
  await editor.quiz("Python da ro'yxatga element qanday qo'shiladi?", ['append()', 'add()', 'push()', 'insert_last()'], [0]);
  await editor.saved();
  await shoot(page, 'muharrir-test');
  await editor.press("Qo'shish");
  await shoot(page, 'muharrir-qoshish');
  await page.keyboard.press('Escape');
  await editor.add('Test');
  await editor.press("Python kodi qo'shish");
  await editor.code('Savoldagi kod', 'x = [1, 2]\nx.append(3)\nprint(len(x))');
  await editor.quiz('Bu kod nima chiqaradi?', ['2', '3'], [1]);
  await editor.saved();
  await shoot(page, 'muharrir-test-kod');
  await editor.add("To'g'ri yoki noto'g'ri");
  await page.getByLabel('Savol', { exact: true }).fill("Python da ro'yxatni o'zgartirsa bo'ladi.");
  await editor.mark(0);
  await shoot(page, 'muharrir-togri-notogri');
  await editor.add('Kod yozish');
  await page.getByLabel('Savol nomi').fill('Ikki baravar');
  await shoot(page, 'muharrir-kod');
  await editor.add('Test');
  await editor.press('Sozlamalar');
  await page.getByLabel('Nomi', { exact: true }).fill("Ro'yxatlar");
  await shoot(page, 'muharrir-sozlamalar');
  await editor.press('Tayyor');
  await editor.press('Saqlash');
  await expect(page.getByRole('dialog', { name: "Bu o'yin hali tayyor emas" })).toBeVisible();
  await shoot(page, 'muharrir-toliqmas');
  await page.keyboard.press('Escape');
  await editor.press("Ko'rish");
  await page.getByRole('button', { name: 'Oldingi savol' }).click({ clickCount: 3, delay: 50 });
  await expect(page.frameLocator('iframe[title="Proyektor"]').locator('.answers')).toBeVisible();
  await shoot(page, 'muharrir-korish');
  await page.keyboard.press('Escape');
  await editor.press("O'chirish");
  await editor.open('Ikki baravar');
  await editor.press("Ko'rish");
  await shoot(page, 'muharrir-korish-kod');
  await page.keyboard.press('Escape');
  await editor.press("O'chirish");
  await page.getByRole('dialog').getByRole('button', { name: "O'chirish" }).click();
  await editor.press('Saqlash');
  await expect(page.getByRole('dialog', { name: "O'yin tayyor" })).toBeVisible();
  await shoot(page, 'muharrir-tayyor-oyna');
});

const LONG_TITLE = "Ro'yxatlar, lug'atlar va to'plamlar bo'yicha 8-sinf uchun takrorlash";

test("o'qituvchi sahifalari suratlari", async ({ room }) => {
  const teacher = await room.teacher();
  const { page } = teacher;
  await teacher.createQuiz('Klass metodlari', ['Bank hisobi', 'Hisoblagich']);
  await teacher.createQuiz("Bo'sh turgan", []);
  await teacher.createQuiz(LONG_TITLE, ['Birinchi klass'], [
    choice(LONG, ANSWERS, 0, { codeBlock: CODE, points: 'DOUBLE' }),
    { type: 'TRUE_FALSE', statement: "Python da ro'yxatni o'zgartirsa bo'ladi.", answers: [{ text: 'a', correct: true }, { text: 'b', correct: false }], timeLimitSeconds: 60, points: 'NONE' },
  ]);
  const { items } = await teacher.api<{ items: { id: string; title: string }[] }>('GET', '/api/quizzes');
  const { id } = items.find(item => item.title === LONG_TITLE)!;
  await teacher.api('PATCH', `/api/quizzes/${id}`, { title: LONG_TITLE, description: "8-sinf, ro'yxatlar mavzusidan keyin. Avval oson savollar, keyin kod yozish." });
  // Chala savol: kartada "Tugallanmagan"
  const editor = await teacher.openEditor('Klass metodlari');
  await editor.add('Test');
  await page.getByLabel('Savol', { exact: true }).fill('Yarim savol');
  await editor.press('Yopish');
  await page.getByRole('dialog').getByRole('button', { name: 'Baribir chiqish' }).click();
  await expect(page.getByText('Tugallanmagan')).toBeVisible();
  await shoot(page, 'sahifa-oyinlarim', SIZES, true);
  await page.getByRole('button', { name: "Ro'yxat", exact: true }).click();
  await shoot(page, 'sahifa-oyinlarim-royxat', SIZES, true);
  for (const [width, height] of SIZES) {
    await page.setViewportSize({ width, height });
    await page.getByRole('button', { name: 'Amallar: Klass metodlari' }).click();
    await shoot(page, 'sahifa-amallar', [[width, height]]);
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: /^Hisob:/ }).click();
    await shoot(page, 'sahifa-hisob', [[width, height]]);
    await page.keyboard.press('Escape');
  }
  await page.setViewportSize({ width: 1280, height: 720 });
  await teacher.choose('Klass metodlari', "Nomini o'zgartirish");
  await shoot(page, 'sahifa-nom');
  await page.keyboard.press('Escape');
  await page.goto(`/oqituvchi/oyinlar/${id}`);
  await expect(page.locator('.savol')).toHaveCount(3);
  await shoot(page, 'sahifa-oyin', SIZES, true);
  await teacher.press("Javoblarni ko'rsatish");
  await expect(page.locator('.savol__javoblar').first()).toBeVisible();
  await page.locator('.savol').nth(1).evaluate(card => card.scrollIntoView());
  await shoot(page, 'sahifa-oyin-javoblar', SIZES, true);
  await page.goto('/kashf-etish');
  await expect(page.getByRole('heading', { name: 'Class va Object' })).toBeVisible();
  await shoot(page, 'sahifa-kashf-etish', SIZES, true);
  await page.goto('/organish');
  await shoot(page, 'sahifa-organish-kirgan');
  const guest = await room.open({ viewport: { width: 1280, height: 720 } });
  for (const [path, name] of [['/', 'ochiq-pin'], ['/kashf-etish', 'ochiq-kashf-etish'], ['/organish', 'ochiq-organish'], ['/oqituvchi/kirish', 'ochiq-kirish']] as const) {
    await guest.goto(path);
    await expect(guest.getByText('Savollar yuklanmoqda')).toHaveCount(0);
    await shoot(guest, name, [[320, 568], ...SIZES]);
  }
});

test('xona sozlamalari, yakun va hisobot suratlari', async ({ room }) => {
  test.setTimeout(240_000);
  const teacher = await room.teacher();
  const { page } = teacher;
  await teacher.createQuiz(LONG_TITLE, ['Birinchi klass'], [
    choice(LONG, ANSWERS, 0, { codeBlock: CODE, points: 'DOUBLE' }),
    choice('Dars yoqdimi?', ['Ha', "Yo'q", 'Bilmayman'], 0, { points: 'NONE' }),
    choice("Bo'sh lug'at qanday yaratiladi?", ['{}', '[]', '()', 'set()'], 0),
  ]);
  await teacher.startGame(LONG_TITLE);
  await teacher.press('Xona sozlamalari');
  for (const name of ["Savol matnini telefonda ko'rsatish", 'Avtomatik davom etish', 'Taxallusni sayt beradi']) {
    await page.getByRole('switch', { name }).click();
    await expect(page.getByRole('switch', { name })).toBeChecked({ checked: name !== "Savol matnini telefonda ko'rsatish" });
  }
  await shoot(page, 'xona-sozlamalar', [[360, 740], [768, 1024], ...PROJECTOR]);
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: /Skaner qiling/ }).click();
  await shoot(page, 'xona-qr', [[360, 740], [768, 1024], ...PROJECTOR]);
  await page.keyboard.press('Escape');
  const phone = await room.open({ viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true });
  await phone.goto('/');
  await shoot(phone, 'telefon-pin', PHONES);
  await phone.getByLabel('PIN kod').pressSequentially(teacher.pin);
  await phone.getByRole('button', { name: 'Davom etish' }).click();
  await expect(phone.getByRole('heading', { name: 'Taxallusni sayt beradi' })).toBeVisible();
  await shoot(phone, 'telefon-taxallus-saytdan', PHONES);
  await phone.getByRole('button', { name: 'Kirish' }).click();
  await expect(phone.locator('.nametag')).toBeVisible();
  await shoot(phone, 'telefon-kirdi', PHONES);
  await teacher.press('Xona sozlamalari');
  await page.getByRole('switch', { name: 'Taxallusni sayt beradi' }).click();
  await expect(page.getByRole('switch', { name: 'Taxallusni sayt beradi' })).toBeChecked({ checked: false });
  await page.keyboard.press('Escape');
  const students = await Promise.all(['Madina', 'Jasur', 'Abdurahmonjon Botir'].map(name => room.student(name, teacher.pin)));
  await expect(page.getByRole('heading', { name: "4 o'quvchi kirdi" })).toBeVisible();
  await shootStage(page, 'xona-lobbi');
  await shoot(page, 'xona-lobbi', [[360, 740], [768, 1024]]);

  const [madina, jasur, abdu] = students;
  const pressAutoplay = (name: string) => teacher.press(name);
  await teacher.begin();
  await pressAutoplay("Avtomatik davom etishni o'chirish");
  await madina!.type(teacher.tasks[0]!.solution);
  await madina!.send();
  await jasur!.type('class Car:\n    brand = "Audi"');
  await jasur!.send();
  await teacher.press('Savolni tugatish');
  await expect(page.locator('.statbar__num').first()).toHaveText('1');
  for (const [i, letters] of (['AB', 'AC', 'BB'] as const).entries()) {
    await teacher.press('Reytingni ochish');
    await teacher.press('Keyingi savol');
    await expect(phone.getByRole('heading', { name: 'Savol proyektorda' })).toBeVisible();
    if (!i) await shoot(phone, 'telefon-matnsiz-kirish', [PHONES[0]]);
    await expect(page.locator('.answers')).toBeVisible();
    await expect(madina!.answer('A')).toBeVisible();
    if (!i) {
      await shoot(phone, 'telefon-matnsiz', PHONES);
      await shootStage(page, 'xona-savol');
    }
    await madina!.choose(letters[0] as 'A');
    await jasur!.choose(letters[1] as 'A');
    if (!i) await shoot(madina!.page, 'telefon-matnsiz-yuborildi', PHONES);
    await teacher.press('Savolni tugatish');
    await expect(page.locator('.bars')).toBeVisible();
    if (i === 1) {
      await pressAutoplay('Avtomatik davom etishni yoqish');
      await expect(page.locator('.ozi')).toBeVisible();
      await shoot(page, 'xona-natija-avtomatik', [PROJECTOR[0]]);
      await pressAutoplay("Avtomatik davom etishni o'chirish");
      await expect(page.locator('.ozi')).toHaveCount(0);
      await shoot(page, 'xona-natija', PROJECTOR);
    }
  }
  await teacher.press('Reytingni ochish');
  await shootStage(page, 'xona-reyting');
  await teacher.press("G'oliblarni ko'rsatish");
  await teacher.press("2-o'rinni ochish");
  await teacher.press("G'olibni ochish");
  await expect(page.locator('.yakunlov__son dd')).toHaveCount(2);
  await shootStage(page, 'xona-yakun');
  await shoot(page, 'xona-yakun', [[360, 740], [768, 1024]]);
  await expect(abdu!.heading("O'yin tugadi").first()).toBeVisible();
  await teacher.press("Hisobotni ko'rish");
  await expect(page.locator('.halqa')).toBeVisible();
  await shoot(page, 'hisobot-umumiy', SIZES, true);
  await page.getByRole('tab', { name: 'Ishtirokchilar' }).click();
  await shoot(page, 'hisobot-ishtirokchilar', SIZES, true);
  await page.getByRole('button', { name: 'Madina', exact: true }).click();
  await shoot(page, 'hisobot-ishtirokchi-ochiq', SIZES, true);
  await page.getByRole('tab', { name: 'Savollar' }).click();
  await shoot(page, 'hisobot-savollar', SIZES, true);
  await page.getByRole('button', { name: /^2\. Kod ishga/ }).click();
  await shoot(page, 'hisobot-savol-ochiq', SIZES, true);
  await page.getByRole('button', { name: '1. Birinchi klass' }).click();
  await expect(page.locator('.codes')).toBeVisible();
  await shoot(page, 'hisobot-kod-ochiq', SIZES, true);
  await page.getByRole('link', { name: 'Hisobotlar', exact: true }).click();
  await expect(page.locator('.reportrow')).toHaveCount(1);
  await shoot(page, 'hisobotlar');
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.getByRole('button', { name: /^Amallar:/ }).click();
  await shoot(page, 'hisobotlar-amallar', [[1280, 800]]);
});
