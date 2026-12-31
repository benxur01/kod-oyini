import { readFileSync } from 'node:fs';
import type { Page } from '@playwright/test';
import type { Report } from '../src/api/types.ts';
import { expect, loseEditor, QuizEditorPage, Student, test } from './play.ts';

/** `npm run e2e -- --real-judge`: javoblarni haqiqiy tekshiruvchi baholaydi, yechim matni bilan solishtirilmaydi. */
const REAL = process.env.E2E_REAL_JUDGE === '1';
const PHONE = { viewport: { width: 360, height: 740 }, isMobile: true, hasTouch: true };

const DOUBLE = 'def double(n):\n    return n * 2';
const GREET = 'def greet(name):\n    return "Salom, " + name';
/** Faqat namunani biladi: haqiqiy tekshiruvchida ham, soxtasida ham ("# qisman") 3 testdan bittasi o'tadi. */
const ONLY_SAMPLE = 'def double(n):  # qisman\n    return 8';

/** Yuklab olingan CSV: qatorlar va kataklar. */
async function download(page: Page): Promise<{ name: string; rows: string[][] }> {
  const waiting = page.waitForEvent('download');
  await page.getByRole('button', { name: 'CSV yuklab olish' }).click();
  const file = await waiting;
  const text = readFileSync(await file.path(), 'utf8');
  expect(text.startsWith('\uFEFF')).toBe(true);
  return { name: file.suggestedFilename(), rows: text.slice(1).trimEnd().split('\r\n').map(line => line.split(';')) };
}

test("qabul: o'qituvchi o'z o'yinini tuzadi, o'ynaydi va hisobotni yuklab oladi", async ({ room }) => {
  const teacher = await room.teacher();
  const { page } = teacher;
  const editor = await teacher.createBlankQuiz();
  await expect(page.getByLabel('Savol', { exact: true })).toBeFocused();
  await editor.rename("Mening o'yinim");
  // Birinchi savol bo'sh test bo'lib turibdi, u kod savoliga aylantiriladi: yo'qoladigan narsa yo'q, so'ralmaydi
  await page.getByLabel('Savol turi').selectOption('Kod yozish');
  await page.getByLabel('Savol nomi').fill('Ikki baravar');
  await page.getByLabel('Shart').fill('double(n) sonni ikkiga ko\'paytirib qaytarsin.');
  await editor.code("Boshlang'ich kod", 'def double(n):\n    pass');
  await editor.code('Namuna test', 'print(double(4))');
  await expect(page.getByText("To'ldiring: kutilgan natija.")).toBeVisible();
  await page.getByLabel('Namuna testning kutilgan natijasi').fill('8');
  await editor.saved();
  await expect(page.getByText('Qoralama')).toHaveCount(0);
  await expect(page.getByText("Yashirin test yo'q.")).toBeVisible();
  await editor.hiddenTest(1, 'print(double(-3))', '-6');
  await editor.hiddenTest(2, 'print(double(2.5))', '5.0');
  await expect(page.getByText("Yashirin test yo'q.")).toHaveCount(0);

  // Yechimdagi xato tekshiruvda ko'rinadi
  await editor.code('Yechim', ONLY_SAMPLE);
  await editor.press('Yechimni tekshirish');
  const panel = page.getByRole('region', { name: 'Yechimni tekshirish' });
  await expect(panel.getByText("Yechim 3 testdan 1 tasidan o'tdi")).toBeVisible({ timeout: 30_000 });
  await expect(panel.getByRole('region', { name: '1-test: kutilgan natija' })).toHaveText('-6');
  await expect(panel.getByRole('region', { name: '1-test: chiqqan natija' })).toHaveText(REAL ? '8' : 'soxta natija');
  if (REAL) {
    await editor.code('Yechim', 'def double(n):\n    return m');
    await editor.press('Yechimni tekshirish');
    await expect(panel.getByText("NameError: name 'm' is not defined").first()).toBeVisible({ timeout: 30_000 });
  }
  await editor.code('Yechim', DOUBLE);
  await expect(panel.getByText("Natija eskirgan: savol keyin o'zgargan. Qayta tekshiring.")).toBeVisible();
  await editor.press('Yechimni tekshirish');
  await expect(panel.getByText("Yechim hamma testdan o'tdi: 3 / 3")).toBeVisible({ timeout: 30_000 });
  await expect(panel.getByText('Natija eskirgan')).toHaveCount(0);

  await editor.add('Kod yozish');
  await expect(page.getByLabel('Savol nomi')).toBeFocused();
  await page.getByLabel('Savol nomi').fill('=Salomlashish');
  await page.getByLabel('Shart').fill('greet(name) salomlashuvni qaytarsin.');
  await editor.code('Namuna test', 'print(greet("Ali"))');
  await page.getByLabel('Namuna testning kutilgan natijasi').fill('Salom, Ali');
  await editor.code('Yechim', GREET);
  await editor.hiddenTest(1, 'print(greet("MAXFIYISM"))', 'Salom, MAXFIYISM');
  // Saqlanishini kutmasdan: oxirgi tahrir baribir o'yinga kiradi
  await editor.start();
  await teacher.readPin();

  const students = [];
  for (const name of ['Madina', 'Jasur', 'Sevara']) {
    const student = new Student(await room.open(PHONE), name);
    if (name === 'Madina') listen(student.page);
    await student.typePin(teacher.pin);
    students.push(student);
  }
  const [madina, jasur, sevara] = students as [Student, Student, Student];
  await teacher.begin();
  // Haqiqiy tekshiruvchi natijaga qaraydi: yechim namunadagidan boshqacha yozilgan
  await madina.type(REAL ? 'double = lambda n: n + n' : DOUBLE);
  await madina.send();
  await jasur.type(ONLY_SAMPLE);
  await jasur.send();
  await sevara.skip();
  await expect(madina.heading("To'g'ri!")).toBeVisible({ timeout: 30_000 });
  await expect(jasur.page.locator('.result__word')).toHaveText("Qisman to'g'ri");
  await teacher.press('Reytingni ochish');
  await teacher.press('Keyingi savol');

  await expect(madina.heading('=Salomlashish')).toBeVisible();
  await madina.type(GREET);
  await madina.send();
  await jasur.type(REAL ? 'def greet(name):\n    return f"Salom, {name}"' : GREET);
  await jasur.send();
  await sevara.type('def greet(name):\n    return name');
  await sevara.send();
  await expect(sevara.heading('Xato')).toBeVisible({ timeout: 30_000 });
  expect(received.length).toBeGreaterThan(5);
  expect(received.filter(text => /MAXFIYISM|double\(-3\)|hiddenTests/.test(text)), "o'quvchiga yashirin test bordi").toEqual([]);

  await teacher.press('Reytingni ochish');
  await teacher.press("G'oliblarni ko'rsatish");
  await teacher.press("2-o'rinni ochish");
  await teacher.press("G'olibni ochish");
  const { gameId } = teacher;
  await expect(page.locator('.yakunlov__son dd')).toHaveText(['50%', '1-savol: Ikki baravar']);
  await teacher.press("Hisobotni ko'rish");
  await expect(page.getByRole('heading', { name: "Hisobot: Mening o'yinim" })).toBeVisible();

  const report = await teacher.api<Report>('GET', `/api/games/${gameId}/report`);
  expect(report.finishedAt).not.toBeNull();
  await expect(page.locator('.halqa b')).toHaveText('50%');
  await expect(page.locator('.umumiy__sonlar dd').nth(1)).toHaveText('2');
  await page.getByRole('tab', { name: 'Ishtirokchilar' }).click();
  const scores = report.players.map(player => String(player.score));
  await expect(page.locator('.table tbody tr')).toHaveCount(3);
  await expect(page.locator('.table tbody th')).toHaveText(['Madina', 'Jasur', 'Sevara']);
  const players = await download(page);
  expect(players.name).toBe(`hisobot-Mening-oyinim-${report.startedAt!.slice(0, 10)}.csv`);
  expect(players.rows).toEqual([
    ["O'rin", 'Taxallus', 'Ball', "To'g'ri", 'Qisman', 'Xato', "O'tkazdi", 'Javobsiz', 'Tekshirilmagan'],
    ['1', 'Madina', scores[0], '2', '0', '0', '0', '0', '0'],
    ['2', 'Jasur', scores[1], '1', '1', '0', '0', '0', '0'],
    ['3', 'Sevara', '0', '0', '0', '1', '1', '0', '0'],
  ]);

  await page.getByRole('tab', { name: 'Savollar' }).click();
  await expect(page.locator('.table tbody th')).toHaveText(['1. Ikki baravar', '2. =Salomlashish']);
  await expect(page.locator('.pct')).toHaveText(['33%', '67%']);
  await page.getByRole('button', { name: "To'g'ri foizi" }).click();
  await expect(page.locator('.table tbody th')).toHaveText(['2. =Salomlashish', '1. Ikki baravar']);
  const tasks = await download(page);
  expect(tasks.name).toBe(players.name);
  expect(tasks.rows.map(row => row.slice(0, 8))).toEqual([
    ['Savol', 'Nomi', "To'g'ri", 'Qisman', 'Xato', "O'tkazdi", 'Javobsiz', 'Tekshirilmagan'],
    ['1', 'Ikki baravar', '1', '1', '0', '1', '0', '0'],
    // Formula bo'lib ishlab ketmaydi
    ['2', "'=Salomlashish", '2', '0', '1', '0', '0', '0'],
  ]);

  // Yakunlangan o'yin hisobotlar ro'yxatida, davom etayotganlar orasida esa yo'q
  await page.getByRole('link', { name: 'Hisobotlar' }).click();
  await expect(page.locator('.reportrow td').nth(1)).toHaveText('3');
  await page.getByRole('link', { name: "Mening o'yinim" }).click();
  await expect(page.locator('.umumiy__sonlar dd').first()).toHaveText('3');
  await page.goto('/oqituvchi');
  await expect(page.getByText("Oxirgi o'yin: bugun")).toBeVisible();
  await expect(page.getByText("Davom etayotgan o'yin")).toHaveCount(0);
});

const received: string[] = [];
/** O'quvchi telefoniga serverdan kelgan hamma narsa. */
function listen(page: Page): void {
  page.on('response', async response => {
    if (response.url().includes('/api/')) received.push(await response.text().catch(() => ''));
  });
  page.on('websocket', socket => socket.on('framereceived', frame => received.push(String(frame.payload))));
}

test("internet uzilsa ham, sahifa yangilansa ham yozilgani yo'qolmaydi", async ({ room }) => {
  room.expected.push(/ERR_INTERNET_DISCONNECTED/);
  const teacher = await room.teacher();
  await teacher.createQuiz('Sinov', ['Birinchi klass', 'Hisoblagich']);
  const { page } = teacher;
  const editor = await teacher.openEditor('Sinov');
  const path = `/api/quizzes/${editor.quizId}`;
  const onServer = async () => (await teacher.api<{ tasks: { title: string; statement: string }[] }>('GET', path)).tasks;

  await page.context().setOffline(true);
  await page.getByLabel('Savol nomi').fill('Uzilganda yozilgan');
  await expect(editor.saveState).toHaveText('Internet kelganda saqlanadi');
  await expect(page.getByText('Internet uzildi. Yozganlaringiz shu brauzerda saqlanadi')).toBeVisible();
  await page.context().setOffline(false);
  await editor.saved();
  expect((await onServer())[0]!.title).toBe('Uzilganda yozilgan');

  // Server javob bermay turganda sahifa yopilib qoldi
  await page.evaluate(() => {
    const send = window.fetch;
    window.fetch = (url, options) => options?.method === 'PUT' ? Promise.reject(new TypeError('uzildi')) : send(url, options);
  });
  await page.getByLabel('Shart').fill('Saqlanmay qolgan shart');
  await editor.add('Kod yozish');
  await page.getByLabel('Savol nomi').fill('Yarim savol');
  await editor.open('Uzilganda yozilgan');
  await expect(page.getByText("Oxirgi o'zgarish saqlanmadi")).toBeVisible();
  await expect(page.getByRole('button', { name: 'Qayta saqlash' })).toBeVisible();
  await page.reload();

  await expect(page.getByText("Saqlanmay qolgan o'zgarish topildi")).toBeVisible();
  await expect(editor.names).toHaveText(['Uzilganda yozilgan', 'Hisoblagich', 'Yarim savol']);
  await expect(page.getByLabel('Shart')).not.toHaveValue('Saqlanmay qolgan shart');
  await editor.press("O'zgarishni tiklash");
  await expect(page.getByLabel('Shart')).toHaveValue('Saqlanmay qolgan shart');
  await expect(editor.saveState).toHaveText('3-savol qoralama');
  const tasks = await onServer();
  expect(tasks).toHaveLength(2);
  expect(tasks[0]!.statement).toBe('Saqlanmay qolgan shart');

  // Qoralama bilan chiqishda so'raladi, brauzerning "Orqaga" tugmasida ham
  const dialog = page.getByRole('dialog', { name: 'Tugallanmagan savol bor' });
  await editor.press('Yopish');
  await expect(dialog).toContainText('3-savol saqlanmagan.');
  await dialog.getByRole('button', { name: 'Qolish' }).click();
  await page.goBack();
  await dialog.getByRole('button', { name: 'Baribir chiqish' }).click();
  await expect(page.getByRole('heading', { name: "O'yinlarim" })).toBeVisible();
  await teacher.openEditor('Sinov');
  await editor.open('Yarim savol');
  await expect(page.getByLabel('Savol nomi')).toHaveValue('Yarim savol');

  // Hisobdan chiqilsa, umumiy kompyuterda yechim qolib ketmaydi
  await editor.press('Yopish');
  await dialog.getByRole('button', { name: 'Baribir chiqish' }).click();
  await teacher.signOut();
  await page.getByRole('dialog', { name: 'Saqlanmagan savollar bor' }).getByRole('button', { name: "O'chirib chiqish" }).click();
  await expect(page.getByRole('heading', { name: 'Xush kelibsiz' })).toBeVisible();
  expect(await page.evaluate(() => Object.keys(localStorage))).toEqual([]);
});

test("kod muharriri yuklanmay qolsa sahifa yopilmaydi: oddiy maydonda yoziladi va saqlanadi", async ({ room }) => {
  room.expected.push(/ERR_INTERNET_DISCONNECTED/);
  const teacher = await room.teacher();
  await teacher.createQuiz('Sinov', ['Birinchi klass']);
  const { page } = teacher;
  const lost = await loseEditor(page);
  const editor = await teacher.openEditor('Sinov');
  const field = (name: string) => page.getByRole('textbox', { name, exact: true });
  await field("Boshlang'ich kod").fill('class Car:\n    pass  # boshlang\'ich');
  expect(lost).not.toEqual([]);
  await expect(page.locator('.editor__plain')).toHaveCount(3);
  await editor.saved();

  await page.context().setOffline(true);
  await field('Yechim').fill('class Car:\n    tezlik = 0');
  await page.getByLabel('Savol nomi').fill('Uzilganda yozilgan');
  await expect(editor.saveState).toHaveText('Internet kelganda saqlanadi');
  await page.context().setOffline(false);
  await editor.saved();
  // Internet qaytgani yozilganini ham, kursorni ham o'zgartirmaydi
  await expect(page.getByLabel('Savol nomi')).toBeFocused();
  await expect(field('Yechim')).toHaveValue('class Car:\n    tezlik = 0');
  await teacher.loadTasks('Sinov');
  expect(teacher.tasks[0]).toMatchObject({
    title: 'Uzilganda yozilgan', starterCode: 'class Car:\n    pass  # boshlang\'ich', solution: 'class Car:\n    tezlik = 0',
  });
});

test("chegaradan oshgan matn maydonida ko'rinadi, darhol chiqilsa ham oxirgi tahrir saqlanadi", async ({ room }) => {
  const teacher = await room.teacher();
  await teacher.createQuiz('Sinov', ['Birinchi klass']);
  const { page } = teacher;
  const editor = await teacher.openEditor('Sinov');
  await page.getByLabel('Savol nomi').fill('a'.repeat(95));
  await expect(page.getByText("Ko'pi bilan 80 ta belgi bo'lsin, hozir 95 ta.")).toBeVisible();
  await expect(editor.saveState).toHaveText("Saqlanmadi: 1-savolni to'g'rilang");
  await expect(page.getByLabel('Savol nomi')).toHaveValue('a'.repeat(95));
  await page.getByLabel('Savol nomi').fill('Tezkor <b>nom</b>');
  await editor.press('Yopish');
  await expect(page.getByRole('heading', { name: "O'yinlarim" })).toBeVisible();
  await teacher.loadTasks('Sinov');
  expect(teacher.tasks[0]!.title).toBe('Tezkor <b>nom</b>');
});

test('ikki oynada bitta savol: qaysi nusxa qolishini o\'qituvchi tanlaydi', async ({ room }) => {
  room.expected.push(/409/);
  const teacher = await room.teacher();
  await teacher.createQuiz('Sinov', ['Birinchi klass']);
  const first = await teacher.openEditor('Sinov');
  const second = new QuizEditorPage(await teacher.page.context().newPage());
  await second.page.goto(teacher.page.url());
  const statement = (page: Page) => page.getByLabel('Shart');
  await expect(statement(second.page)).not.toHaveValue('');

  await statement(first.page).fill('Birinchi oyna');
  await first.saved();
  await expect.poll(async () => { await teacher.loadTasks('Sinov'); return teacher.tasks[0]!.statement; }).toBe('Birinchi oyna');
  await statement(second.page).fill('Ikkinchi oyna');
  await expect(second.page.getByText("Bu savol boshqa oynada o'zgartirilgan")).toBeVisible();
  await expect(statement(second.page)).toHaveValue('Ikkinchi oyna');
  await second.press('Boshqa oynadagisini ochish');
  await expect(statement(second.page)).toHaveValue('Birinchi oyna');
  await second.saved();

  await statement(second.page).fill('Ikkinchi oyna yana');
  await expect.poll(async () => { await teacher.loadTasks('Sinov'); return teacher.tasks[0]!.statement; }).toBe('Ikkinchi oyna yana');
  await statement(first.page).fill('Birinchi oyna qoladi');
  await first.press('Menikini saqlash');
  await first.saved();
  await expect.poll(async () => { await teacher.loadTasks('Sinov'); return teacher.tasks[0]!.statement; }).toBe('Birinchi oyna qoladi');
});

test("tartib va o'chirish: sichqoncha, klaviatura, tugmalar", async ({ room }) => {
  const teacher = await room.teacher();
  await teacher.createQuiz('Sinov', ['Birinchi klass', 'Hisoblagich', 'Bank hisobi']);
  const { page } = teacher;
  const editor = await teacher.openEditor('Sinov');
  const order = async () => { await teacher.loadTasks('Sinov'); return teacher.tasks.map(task => task.title); };
  const grip = (name: string) => editor.list.getByRole('button', { name: new RegExp(`^${name}, \\d-o'rin`) });
  await expect(editor.names).toHaveText(['Birinchi klass', 'Hisoblagich', 'Bank hisobi']);

  const from = (await grip('Bank hisobi').boundingBox())!;
  const to = (await grip('Birinchi klass').boundingBox())!;
  await page.mouse.move(from.x + 10, from.y + 20);
  await page.mouse.down();
  await page.mouse.move(to.x + 10, to.y + 60, { steps: 5 });
  await page.mouse.move(to.x + 10, to.y + 5, { steps: 5 });
  await page.mouse.up();
  await expect(editor.names).toHaveText(['Bank hisobi', 'Birinchi klass', 'Hisoblagich']);
  await expect.poll(order).toEqual(['Bank hisobi', 'Birinchi klass', 'Hisoblagich']);

  await grip('Bank hisobi').focus();
  await page.keyboard.press('ArrowDown');
  await expect(grip('Bank hisobi')).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(editor.names).toHaveText(['Birinchi klass', 'Hisoblagich', 'Bank hisobi']);
  await editor.open('Hisoblagich');
  await editor.press('Savolni oldinga surish');
  await expect(page.getByRole('button', { name: 'Savolni oldinga surish' })).toBeDisabled();
  await editor.saved();
  await expect.poll(order).toEqual(['Hisoblagich', 'Birinchi klass', 'Bank hisobi']);

  await editor.press("O'chirish");
  const dialog = page.getByRole('dialog', { name: '"Hisoblagich" o\'chirilsinmi?' });
  await dialog.getByRole('button', { name: 'Qoldirish' }).click();
  await expect(editor.names).toHaveCount(3);
  await editor.press("1-savolni o'chirish");
  await dialog.getByRole('button', { name: "O'chirish" }).click();
  await expect(editor.names).toHaveText(['Birinchi klass', 'Bank hisobi']);
  await expect(page.getByLabel('Savol nomi')).toHaveValue('Birinchi klass');

  await editor.press("Qo'shish");
  await page.getByRole('tab', { name: 'Tayyor topshiriqlar' }).click();
  await page.getByRole('checkbox', { name: 'Hisoblagich', exact: true }).check();
  await editor.press("Tanlanganlarni qo'shish");
  await expect(editor.names).toHaveText(['Birinchi klass', 'Bank hisobi', 'Hisoblagich']);
  await page.reload();
  await expect(editor.names).toHaveText(['Birinchi klass', 'Bank hisobi', 'Hisoblagich']);

  await editor.rename('Yangi nom');
  await editor.press('Sozlamalar');
  await editor.press("O'yinni o'chirish");
  await page.getByRole('dialog', { name: "O'yin o'chirilsinmi?" }).getByRole('button', { name: "O'chirish" }).click();
  await expect(page.getByRole('heading', { name: "Hali o'yin yo'q" })).toBeVisible();
});

test("davom etayotgan o'yinga kutubxonadan qaytiladi", async ({ room }) => {
  const teacher = await room.teacher();
  await teacher.createQuiz('Sinov', ['Birinchi klass', 'Hisoblagich']);
  await teacher.startGame('Sinov');
  const sevara = await room.student('Sevara', teacher.pin);
  await teacher.begin();
  const { page, pin } = teacher;
  await page.goto('/oqituvchi');
  const strip = page.getByRole('region', { name: "Davom etayotgan o'yinlar" });
  await expect(strip).toContainText(`${pin.slice(0, 3)} ${pin.slice(3)}`);
  await expect(strip).toContainText("1-savol / 2, savol ochiq, 1 o'quvchi");
  await strip.getByRole('button', { name: "O'yinga qaytish: Sinov" }).click();
  await expect(page.getByText('0 / 1 yubordi')).toBeVisible();
  await sevara.skip();
  await teacher.press('Reytingni ochish');
  await teacher.press("O'yinni yakunlash");
  await page.getByRole('dialog').getByRole('button', { name: "O'yinni yakunlash" }).click();
  await teacher.press("O'yinni yakunlash");
  await expect(page.getByRole('heading', { name: "O'yinlarim" })).toBeVisible();
  await expect(page.getByText("Oxirgi o'yin: bugun")).toBeVisible();
  await expect(strip).toHaveCount(0);
});
