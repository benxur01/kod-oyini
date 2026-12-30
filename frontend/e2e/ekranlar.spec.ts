import { fileURLToPath } from 'node:url';
import type { Page } from '@playwright/test';
import { expect, test } from './play.ts';

const FOLDER = fileURLToPath(new URL('./natija/', import.meta.url));
const SIZES = [[360, 740], [768, 1024], [1280, 800], [1920, 1080]] as const;

/** Asosiy ekranlarning suratlari e2e/natija/ ga: dizayn bilan solishtirish uchun. Yo'l-yo'lakay sahifa kengayib ketmasligini tekshiradi. */
async function shoot(page: Page, name: string, sizes: readonly (readonly [number, number])[] = SIZES) {
  await expect(page.getByText('Ochilmoqda', { exact: true })).toHaveCount(0);
  const original = page.viewportSize()!;
  for (const [width, height] of sizes) {
    await page.setViewportSize({ width, height });
    await page.evaluate(() => document.fonts.ready);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect.soft(overflow, `${name}, ${width}px: gorizontal aylantirish`).toBeLessThanOrEqual(0);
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
  await guest.goto('/?pin=482913');
  await shoot(guest, 'oquvchi-taxallus');

  const teacher = await room.teacher();
  const { page } = teacher;
  await shoot(page, 'oqituvchi-kutubxona-bosh');
  await page.getByRole('button', { name: "Yangi o'yin" }).click();
  await page.getByRole('checkbox', { name: 'Hisoblagich', exact: true }).check();
  await page.getByLabel("O'yin nomi").fill('Klass metodlari');
  await shoot(page, 'oqituvchi-yangi-oyin');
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
  await teacher.press('Vaqtni tugatish');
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
  await teacher.press('Hisobotni ochish');
  await expect(page.getByRole('heading', { name: 'Hisobot: Klass metodlari' })).toBeVisible();
  await shoot(page, 'oqituvchi-hisobot-oquvchilar');
  await teacher.press("Hisobotni o'chirish");
  await shoot(page, 'oqituvchi-hisobot-ochirish');
  await page.keyboard.press('Escape');
  await page.getByRole('tab', { name: 'Savollar' }).click();
  await shoot(page, 'oqituvchi-hisobot-savollar');
  await page.getByRole('button', { name: 'Hisobotlar' }).click();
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
  const empty = await teacher.createEmptyQuiz('Vorislik');
  await shoot(page, 'oqituvchi-muharrir-bosh');
  await empty.press("Birinchi savolni qo'shish");
  await page.getByLabel('Savol nomi').fill('Hayvonlar');
  await shoot(page, 'oqituvchi-muharrir-qoralama');
  await empty.press("Savolni o'chirish");
  await page.getByRole('dialog').getByRole('button', { name: "O'chirish" }).click();
  await empty.press("O'yinlarim");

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
  await editor.press('Tayyor topshiriqlar');
  await page.getByRole('checkbox', { name: 'Bank hisobi', exact: true }).check();
  await shoot(page, 'oqituvchi-muharrir-tayyor');
  await page.keyboard.press('Escape');

  await editor.press('Boshlash');
  await teacher.readPin();
  await page.goto('/oqituvchi');
  await expect(page.getByText("Davom etayotgan o'yin")).toBeVisible();
  await shoot(page, 'oqituvchi-kutubxona-davom');
});
