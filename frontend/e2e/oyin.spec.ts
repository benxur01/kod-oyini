import { expect, test } from './play.ts';

test("1 o'qituvchi va 3 o'quvchi PIN dan shohsupagacha", async ({ room }) => {
  const teacher = await room.teacher();
  await teacher.createQuiz('Klass metodlari', ['Birinchi klass', 'Hisoblagich']);
  await teacher.startGame('Klass metodlari');
  await expect(teacher.page.getByRole('button', { name: "O'yinni boshlash" })).toBeDisabled();

  const madina = await room.student('Madina', teacher.pin);
  const jasur = await room.student('Jasur', teacher.pin);
  const sevara = await room.student('Sevara', teacher.pin);
  await expect(teacher.page.getByRole('heading', { name: "3 o'quvchi kirdi" })).toBeVisible();
  for (const student of [madina, jasur, sevara]) await expect(student.page.getByText('Python tayyor')).toBeVisible({ timeout: 60_000 });
  await expect(teacher.page.getByRole('button', { name: 'Madina, tayyor. Chiqarish' })).toBeVisible();

  await teacher.press("O'yinni boshlash");
  await expect(teacher.page.getByRole('heading', { name: 'Tayyorlaning' })).toBeVisible();
  await expect(madina.heading('Tayyorlaning')).toBeVisible();

  // Madina avval xato yozadi, izohni ko'radi, tuzatadi va yuboradi
  await expect(madina.heading('Birinchi klass')).toBeVisible();
  await madina.type('class Car');
  await expect(madina.lint).toContainText("1-qatorda xato: qator oxirida ':' yetishmayapti");
  await expect(madina.page.locator('.cm-line.is-bad')).toHaveText('class Car');
  await madina.type(teacher.tasks[0]!.solution);
  await expect(madina.lint).toContainText("Namuna testdan o'tdi");
  await expect(madina.page.locator('.cm-line.is-bad')).toHaveCount(0);
  await madina.press("Sinab ko'rish");
  await expect(madina.page.getByText("Natija to'g'ri. Endi javobni yuboring.")).toBeVisible();
  await madina.send();

  await jasur.type('class Car:\n    brand = "Audi"');
  await expect(jasur.lint).toContainText("Kodda xato yo'q, lekin natija hali mos emas");
  await jasur.press("Sinab ko'rish");
  await expect(jasur.page.getByText('BMW chiqishi kerak edi, Audi chiqdi.')).toBeVisible();
  await jasur.send();
  await expect(teacher.page.getByText('2 / 3 yubordi')).toBeVisible();
  await sevara.skip();

  // Hamma yubordi: natija o'zi ochiladi
  await expect(madina.heading("To'g'ri!")).toBeVisible();
  await expect(madina.page.getByText("1-o'rin")).toBeVisible();
  await expect(jasur.heading('Xato')).toBeVisible();
  await expect(sevara.heading("O'tkazib yubordingiz")).toBeVisible();
  await expect(teacher.page.getByRole('heading', { name: 'Birinchi klass: natija' })).toBeVisible();
  await expect(teacher.page.getByRole('group', { name: 'Namuna yechim' })).toContainText('brand = "BMW"');
  await expect(teacher.page.locator('.statbar__num')).toHaveText(['1', '1', '1']);

  await teacher.press("O'quvchilar kodi");
  await teacher.page.getByRole('button', { name: /^Jasur/ }).click();
  await expect(teacher.page.getByRole('group', { name: 'Jasur kodi' })).toContainText('"Audi"');
  await teacher.press('Ismlarni yashirish');
  await expect(teacher.page.getByText('Jasur')).toHaveCount(0);

  await teacher.press('Reytingni ochish');
  await expect(teacher.page.locator('.board__name')).toHaveText(['Madina', 'Jasur', 'Sevara']);
  await teacher.press('Keyingi savol');

  // 2-savol: ikki o'quvchi to'g'ri yechadi
  await expect(jasur.heading('Hisoblagich')).toBeVisible({ timeout: 10_000 });
  await jasur.type(teacher.tasks[1]!.solution);
  await expect(jasur.lint).toContainText("Namuna testdan o'tdi");
  await jasur.send();
  await madina.type(teacher.tasks[1]!.solution);
  await madina.send();
  await sevara.skip();
  await expect(madina.page.getByText('Ketma-ket 2 ta uchun')).toBeVisible();
  await expect(jasur.heading("To'g'ri!")).toBeVisible();

  await teacher.press('Reytingni ochish');
  await teacher.press("G'oliblarni ko'rsatish");
  await expect(teacher.page.getByRole('heading', { name: "3-o'rin" })).toBeVisible();
  await expect(teacher.page.getByText('Madina')).toHaveCount(0);
  await teacher.press("2-o'rinni ochish");
  await teacher.press("G'olibni ochish");
  await expect(teacher.page.getByRole('heading', { name: "G'olib: Madina" })).toBeVisible();
  await expect(madina.heading('Shohsupaga chiqdingiz!')).toBeVisible();
  await expect(madina.page.getByText("Madina, 3 o'quvchi ichida")).toBeVisible();
  await expect(sevara.page.getByText("Bu safar ball to'planmadi.")).toBeVisible();

  const { host } = await teacher.state();
  const scores = Object.fromEntries(host!.players.map(player => [player.nickname, player.score]));
  expect(scores['Madina']).toBeGreaterThan(scores['Jasur']!);
  expect(scores['Jasur']).toBeGreaterThan(500);
  expect(scores['Sevara']).toBe(0);

  const { gameId } = teacher;
  await teacher.press("O'yinni yakunlash");
  await expect(teacher.page.getByRole('heading', { name: "O'yinlarim" })).toBeVisible();
  expect((await teacher.api<{ status: string }>('GET', `/api/games/${gameId}/state`)).status).toBe('FINISHED');
  // Tugagan o'yinda ham o'rin ko'rinib turadi, telefonda kod qolmaydi
  await madina.page.reload();
  await expect(madina.heading('Shohsupaga chiqdingiz!')).toBeVisible();
  expect(await madina.page.evaluate(() => Object.keys(localStorage))).toEqual(['kod-oyini:oquvchi']);
  await madina.press('Bosh sahifa');
  await expect(madina.page.getByLabel('PIN kod')).toHaveValue('');
});
