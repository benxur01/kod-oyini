import type { Page } from '@playwright/test';
import { expect, test, type Classroom } from './play.ts';

const DESKTOP = { viewport: { width: 1280, height: 720 } };
const phone = (width: number, height: number) => ({ viewport: { width, height }, isMobile: true, hasTouch: true });

const menu = (page: Page) => page.getByRole('navigation', { name: 'Asosiy menyu' });
const follow = (page: Page, name: string) => page.getByRole('banner').getByRole('link', { name, exact: true }).click();
const createDialog = (page: Page) => page.getByRole('dialog', { name: "Yangi o'yin" });
const overflow = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

/** Hisobi bor, lekin shu brauzerda hali kirmagan o'qituvchi. */
async function signedOut(room: Classroom) {
  const { email, password } = await room.teacher();
  const page = await room.open(DESKTOP);
  const signIn = async () => {
    await expect(page.getByRole('heading', { name: 'Xush kelibsiz' })).toBeVisible();
    await page.getByLabel('Email').fill(email);
    await page.getByLabel('Parol', { exact: true }).fill(password);
    await page.getByRole('button', { name: 'Kirish' }).click();
  };
  return { page, signIn };
}

test("Yaratish: kirgandan keyin yangi o'yin oynasi ochiladi, Orqaga uni qayta ochmaydi", async ({ room }) => {
  const { page, signIn } = await signedOut(room);
  await page.goto('/');
  await follow(page, 'Yaratish');
  await signIn();
  await expect(createDialog(page)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(createDialog(page)).toBeHidden();
  await expect(page).toHaveURL('/oqituvchi');

  await follow(page, 'Yaratish');
  await createDialog(page).getByRole('button', { name: "Bo'sh o'yin" }).click();
  await expect(page.getByRole('heading', { name: "Nomsiz o'yin" })).toBeVisible();
  // Muharrirning o'z paneli bor, sayt menyusi yo'q
  await expect(menu(page)).toHaveCount(0);
  await page.goBack();
  // Tegilmagan yangi o'yin ro'yxatda qolmaydi
  await expect(page.getByRole('heading', { name: "Hali o'yin yo'q" })).toBeVisible();
  await expect(createDialog(page)).toHaveCount(0);
});

test("Yaratish: ro'yxatdan o'tgandan keyin ham oyna ochiladi", async ({ room }) => {
  const page = await room.open(DESKTOP);
  await page.goto('/kashf-etish');
  await follow(page, 'Yaratish');
  // Formadagi va yuqoridagi havolalar bilan u yoqdan bu yoqqa o'tilsa ham manzil yo'qolmaydi
  await page.getByRole('button', { name: "Ro'yxatdan o'tish" }).click();
  await follow(page, 'Kirish');
  await page.getByRole('button', { name: 'Parolni unutdim' }).click();
  await page.getByRole('button', { name: 'Kirishga qaytish' }).click();
  await follow(page, "Ro'yxatdan o'tish");
  await page.getByLabel('Ism va familiya').fill('Dilnoza Karimova');
  await page.getByLabel('Email').fill(`sinov-${crypto.randomUUID()}@maktab.example`);
  await page.getByLabel('Parol', { exact: true }).fill(crypto.randomUUID());
  await page.getByRole('button', { name: 'Hisob ochish' }).click();
  await expect(createDialog(page)).toBeVisible();
});

test("O'ynash: kirgandan keyin o'yinlar ro'yxati, menyu butun saytda", async ({ room }) => {
  const { page, signIn } = await signedOut(room);
  await page.goto('/');
  await follow(page, "O'ynash");
  await signIn();
  await expect(page.getByRole('heading', { name: "O'yinlarim" })).toBeVisible();
  await expect(createDialog(page)).toHaveCount(0);
  await expect(menu(page).getByRole('link', { name: "O'yinlarim" })).toHaveAttribute('aria-current', 'page');
  await expect(page.getByRole('banner')).toContainText('Dilnoza Karimova');

  // Logotip ochiq sahifalarga olib chiqadi
  await follow(page, "Kod o'yini");
  await follow(page, "O'rganish");
  await expect(page.getByRole('heading', { name: 'Tez orada' })).toBeVisible();
  await page.getByRole('button', { name: 'Bosh sahifa' }).click();
  await expect(page.getByLabel('PIN kod')).toBeVisible();
  // Ochiq sahifadan ham chiqsa bo'ladi
  await page.reload();
  await page.getByRole('button', { name: /^Hisob:/ }).click();
  await page.getByRole('menuitem', { name: 'Chiqish' }).click();
  await expect(page.getByRole('banner').getByRole('link', { name: 'Kirish' })).toBeVisible();
  await follow(page, "O'ynash");
  await expect(page.getByRole('heading', { name: 'Xush kelibsiz' })).toBeVisible();
});

test("Kashf etish kirmasdan ochiladi, savollarning faqat nomi ko'rinadi", async ({ room }) => {
  const page = await room.open(DESKTOP);
  await page.goto('/');
  const response = page.waitForResponse('**/api/library/catalog');
  await follow(page, 'Kashf etish');
  await expect(page.getByText("11 ta dars bo'yicha 50 ta tayyor savol.")).toBeVisible();
  await expect(page.getByRole('listitem').filter({ hasText: '51-dars' })).toContainText('Bank hisobi');
  const items = await (await response).json() as object[];
  expect(new Set(items.flatMap(item => Object.keys(item)))).toEqual(new Set(['id', 'lesson', 'lessonTitle', 'title']));

  room.expected.push(/ERR_FAILED/);
  let down = true;
  await page.route('**/api/library/catalog', route => down ? route.abort() : route.continue());
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Savollar ochilmadi' })).toBeVisible();
  down = false;
  await page.getByRole('button', { name: 'Qayta urinish' }).click();
  await expect(page.getByText('Bank hisobi')).toBeVisible();
});

test("PIN sahifasi so'rov yubormaydi va o'qituvchi qismini yuklamaydi, eskirgan belgi kirish sahifasiga olib boradi", async ({ room }) => {
  room.expected.push(/401/);
  const page = await room.open(DESKTOP);
  const loaded: string[] = [];
  page.on('request', request => loaded.push(new URL(request.url()).pathname));
  for (const hint of [false, true]) {
    if (hint) await page.evaluate(() => localStorage.setItem('kod-oyini:kirgan', '1'));
    await page.goto('/', { waitUntil: 'networkidle' });
    await expect(hint ? page.getByRole('button', { name: /^Hisob:/ }) : page.getByRole('banner').getByRole('link', { name: 'Kirish' })).toBeVisible();
  }
  expect(loaded.filter(path => /^\/api|TeacherApp|DiscoverPage|LearnPage|CodeEditor|GamePage|pyodide/.test(path))).toEqual([]);

  await follow(page, 'Yaratish');
  await expect(page.getByRole('heading', { name: 'Xush kelibsiz' })).toBeVisible();
  await expect(page.getByRole('banner').getByRole('link', { name: 'Kirish' })).toBeVisible();
  expect(await page.evaluate(() => localStorage.length)).toBe(0);
});

test("o'yin paytida va taxallus so'ralganda menyu yo'q", async ({ room }) => {
  const teacher = await room.teacher();
  await teacher.createQuiz('Sinov', ['Birinchi klass']);
  await expect(menu(teacher.page)).toBeVisible();
  await teacher.startGame('Sinov');
  await expect(menu(teacher.page)).toHaveCount(0);

  const page = await room.open(DESKTOP);
  await page.goto('/');
  await expect(menu(page)).toBeVisible();
  await page.getByLabel('PIN kod').pressSequentially(teacher.pin);
  await page.getByRole('button', { name: 'Davom etish' }).click();
  await expect(page.getByLabel('Taxallus')).toBeVisible();
  await expect(menu(page)).toHaveCount(0);
  await page.goto(`/?pin=${teacher.pin}`);
  await expect(page.getByLabel('Taxallus')).toBeVisible();
  await expect(menu(page)).toHaveCount(0);

  const sevara = await room.student('Sevara', teacher.pin);
  await teacher.begin();
  await expect(sevara.heading('Birinchi klass')).toBeVisible();
  await expect(menu(sevara.page)).toHaveCount(0);
  await expect(menu(teacher.page)).toHaveCount(0);
  await teacher.page.reload();
  await expect(teacher.page.getByText('0 / 1 yubordi')).toBeVisible();
  await expect(menu(teacher.page)).toHaveCount(0);
});

test("muharrir: Yopish va Orqaga saqlanmagan savolni so'raydi, chiqishda qoralama o'chishi aytiladi", async ({ room }) => {
  const teacher = await room.teacher();
  await teacher.createQuiz('Sinov', ['Birinchi klass']);
  const { page } = teacher;
  const editor = await teacher.openEditor('Sinov');
  await expect(menu(page)).toHaveCount(0);
  // Saqlasa bo'ladigan tahrir so'ralmasdan saqlanadi
  await page.getByLabel('Savol nomi').fill('Yangi nom');
  await editor.press('Yopish');
  await expect(page.getByRole('heading', { name: "O'yinlarim" })).toBeVisible();
  await expect(menu(page)).toBeVisible();
  await teacher.loadTasks('Sinov');
  expect(teacher.tasks[0]!.title).toBe('Yangi nom');

  await teacher.openEditor('Sinov');
  await editor.add('Test');
  await page.getByLabel('Savol', { exact: true }).fill('Yarim savol');
  const dialog = page.getByRole('dialog', { name: 'Tugallanmagan savol bor' });
  for (const leave of [() => editor.press('Yopish'), () => page.goBack()]) {
    await leave();
    await expect(dialog).toContainText('2-savol saqlanmagan.');
    await dialog.getByRole('button', { name: 'Qolish' }).click();
    await expect(page.getByLabel('Savol', { exact: true })).toHaveValue('Yarim savol');
  }
  // "Qolish" dan keyin sahifa chizilishga ulgurmasdan Orqaga: sekin kompyuterda shunday bo'ladi
  await editor.press('Yopish');
  await dialog.getByRole('button', { name: 'Qolish' }).evaluate((button: HTMLElement) => {
    button.click();
    history.back();
  });
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: 'Qolish' }).click();
  await expect(dialog).toBeHidden();
  await editor.press('Yopish');
  await dialog.getByRole('button', { name: 'Baribir chiqish' }).click();

  // Hisobdan chiqish: qoralama o'chishi aytiladi
  await teacher.signOut();
  await page.getByRole('dialog', { name: 'Saqlanmagan savollar bor' }).getByRole('button', { name: "O'chirib chiqish" }).click();
  await expect(page.getByRole('heading', { name: 'Xush kelibsiz' })).toBeVisible();
  expect(await page.evaluate(() => Object.keys(localStorage))).toEqual([]);
});

test("muharrir: yangi o'yin yaratilayotganda Yopish: «Baribir chiqish» chiqaradi, qoralama yaratilgan o'yinda turadi", async ({ room }) => {
  const teacher = await room.teacher();
  const { page } = teacher;
  const editor = await teacher.createBlankQuiz();
  let release = () => {};
  const released = new Promise<void>(done => { release = done; });
  await page.route('**/api/quizzes', async route => {
    await released;
    await route.continue();
  });
  const creating = page.waitForRequest(request => request.method() === 'POST' && request.url().endsWith('/api/quizzes'));
  await page.getByLabel('Savol', { exact: true }).fill('Yarim savol');
  await creating;
  const dialog = page.getByRole('dialog', { name: 'Tugallanmagan savol bor' });
  await editor.press('Yopish');
  release();
  await expect(dialog).toContainText('1-savol saqlanmagan.');
  await dialog.getByRole('button', { name: 'Baribir chiqish' }).click();
  await expect(page.getByRole('heading', { name: "O'yinlarim" })).toBeVisible();
  await teacher.openEditor("Nomsiz o'yin");
  await expect(page.getByLabel('Savol', { exact: true })).toHaveValue('Yarim savol');
});

test("telefon: PIN aylantirmasdan ko'rinadi, besh band doim ochiq turadi, sahifa kengaymaydi", async ({ room }) => {
  const page = await room.open(phone(360, 640));
  await page.goto('/');
  const links = menu(page).getByRole('link');
  await expect(links).toHaveText(['Kashf etish', "O'rganish", "O'ynash", 'Yaratish', "Qo'shilish"]);
  for (const target of [page.getByLabel('PIN kod'), page.getByRole('button', { name: 'Davom etish' }), ...await links.all()]) {
    await expect(target).toBeInViewport({ ratio: 1 });
  }
  const heights = await page.getByRole('banner').locator('a, button').evaluateAll(items => items.filter(item => item.checkVisibility()).map(item => item.getBoundingClientRect().height));
  expect(Math.min(...heights)).toBeGreaterThanOrEqual(44);
  await follow(page, "O'rganish");
  await expect(page.getByRole('heading', { name: 'Tez orada' })).toBeVisible();

  await page.setViewportSize({ width: 320, height: 568 });
  for (const path of ['/', '/kashf-etish', '/organish', '/oqituvchi/kirish', '/oqituvchi/royxat', '/oqituvchi/parol', '/parol-tiklash']) {
    await page.goto(path);
    await expect(links).toHaveCount(5);
    expect.soft(await overflow(page), path).toBeLessThanOrEqual(0);
    // Yozuvlar kesilmaydi ham, bir-biriga ham kirmaydi
    const clipped = await links.evaluateAll(items => items.filter(item => item.scrollWidth > item.clientWidth + 1).map(item => item.textContent));
    expect.soft(clipped, path).toEqual([]);
  }
});

test("uzun ism yuqori panelni kengaytirmaydi, chiqish doim yetarli", async ({ room }) => {
  const name = 'Abdurahmonjon '.repeat(5).trim();
  const { page } = await room.teacher(name);
  // Ochiq sahifa yangilanganda ism hali noma'lum (so'rov yuborilmaydi), tugma esa turibdi
  const account = page.getByRole('button', { name: /^Hisob:/ });
  await expect(account).toHaveAccessibleName(`Hisob: ${name}`);
  for (const path of ['/oqituvchi', '/oqituvchi/hisobotlar', '/kashf-etish', '/organish']) {
    await page.goto(path);
    for (const width of [320, 768, 1024, 1200, 1280]) {
      await page.setViewportSize({ width, height: 720 });
      expect.soft(await overflow(page), `${path}, ${width}px`).toBeLessThanOrEqual(0);
      await expect(account).toBeInViewport({ ratio: 1 });
      await account.click();
      await expect(page.getByRole('menuitem', { name: 'Chiqish' })).toBeInViewport({ ratio: 1 });
      expect.soft(await overflow(page), `${path}, ${width}px, ochiq`).toBeLessThanOrEqual(0);
      await page.keyboard.press('Escape');
      await expect(account).toBeFocused();
    }
  }
});
