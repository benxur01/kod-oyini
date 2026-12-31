import type { Page } from '@playwright/test';
import { expect, test, type Classroom, type Student, type Teacher } from './play';

/** Buyruq serverda bajariladi, yangi bosqich hodisada keladi, javobning o'zi esa `release` gacha yo'lda qoladi. */
async function hold(page: Page, action: 'next' | 'end'): Promise<() => void> {
  let release = () => {};
  const released = new Promise<void>(done => { release = done; });
  await page.route(`**/api/games/*/${action}`, async route => {
    const response = await route.fetch();
    await released;
    await route.fulfill({ response });
  });
  return release;
}

/** Birinchi savolning natijasi ochiq, o'quvchi javob bermagan. */
async function reveal(room: Classroom, tasks: string[]): Promise<Teacher> {
  const teacher = await room.teacher();
  await teacher.createQuiz('Sinov', tasks);
  await teacher.startGame('Sinov');
  const sevara: Student = await room.student('Sevara', teacher.pin);
  await teacher.begin();
  await sevara.skip();
  await expect(teacher.page.getByRole('button', { name: 'Reytingni ochish' })).toBeVisible();
  return teacher;
}

test("javob kechiksa ham shohsupadagi birinchi bosish o'tadi: yakunlash", async ({ room }) => {
  const teacher = await reveal(room, ['Birinchi klass']);
  const { page } = teacher;
  await teacher.press('Reytingni ochish');
  await expect(page.getByRole('heading', { name: 'Reyting' })).toBeVisible();
  const release = await hold(page, 'next');
  await teacher.press("G'oliblarni ko'rsatish");
  await teacher.press("O'yinni yakunlash");
  await expect(page.getByRole('heading', { name: "O'yinlarim" })).toBeVisible();
  await expect(page.getByRole('region', { name: "Davom etayotgan o'yinlar" })).toHaveCount(0);
  release();
});

test("javob kechiksa ham shohsupadagi birinchi bosish o'tadi: hisobot", async ({ room }) => {
  const teacher = await reveal(room, ['Birinchi klass']);
  const { page } = teacher;
  await teacher.press('Reytingni ochish');
  await expect(page.getByRole('heading', { name: 'Reyting' })).toBeVisible();
  const release = await hold(page, 'next');
  await teacher.press("G'oliblarni ko'rsatish");
  await teacher.press("Hisobotni ko'rish");
  await expect(page.getByRole('heading', { name: 'Hisobot: Sinov' })).toBeVisible();
  release();
});

test("javob kechiksa ham reytingda o'yin oynadan yakunlanadi, shohsupadan hisobotga o'tiladi", async ({ room }) => {
  const teacher = await reveal(room, ['Birinchi klass', 'Hisoblagich']);
  const { page } = teacher;
  const releaseNext = await hold(page, 'next');
  const releaseEnd = await hold(page, 'end');
  await teacher.press('Reytingni ochish');
  await teacher.press("O'yinni yakunlash");
  await page.getByRole('dialog').getByRole('button', { name: "O'yinni yakunlash" }).click();
  await expect(page.getByRole('heading', { name: "O'yin tugadi" })).toBeVisible();
  // Reytingdagi /end ning javobi hali yo'lda, shohsupaniki ham kechikadi: tugma kutayotganini ko'rsatadi
  await teacher.press("Hisobotni ko'rish");
  await expect(page.getByRole('button', { name: "Hisobotni ko'rish" })).toHaveAttribute('aria-busy', 'true');
  releaseEnd();
  await expect(page.getByRole('heading', { name: 'Hisobot: Sinov' })).toBeVisible();
  releaseNext();
});

test("ikki marta bosish bitta bosqich suradi", async ({ room }) => {
  const teacher = await reveal(room, ['Birinchi klass', 'Hisoblagich']);
  const { page } = teacher;
  const next = page.getByRole('button', { name: 'Keyingi savol' });
  const { x, y, width, height } = (await page.getByRole('button', { name: 'Reytingni ochish' }).boundingBox())!;
  await page.mouse.click(x + width / 2, y + height / 2);
  // Ikkinchi bosish yangi ekrandagi tugmaga tushadi, avvalgi buyruq esa tugab bo'lgan
  await expect(next).toBeVisible();
  await page.waitForLoadState('networkidle');
  expect(await page.evaluate(([left, top]) => document.elementFromPoint(left!, top!)?.closest('button')?.textContent, [x + width / 2, y + height / 2]))
    .toBe('Keyingi savol');
  await page.mouse.down({ clickCount: 2 });
  await page.mouse.up({ clickCount: 2 });
  await page.waitForTimeout(500);
  expect((await teacher.state()).status).toBe('SCOREBOARD');
  // Alohida bosish esa darhol o'tadi
  await next.click();
  await expect(page.getByRole('heading', { name: 'Reyting' })).toBeHidden();
  expect((await teacher.state()).index).toBe(1);
});
