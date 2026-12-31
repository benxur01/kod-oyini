import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { RoundResult } from '../api/types';
import { OnlineContext } from '../ui/surface';
import { Final, Result, sentText } from './screens';
import type { Answer } from './storage';

afterEach(cleanup);

const me = { playerId: 'p', nickname: '<b>Sevara</b>', score: 0, streak: 0, submitted: true, round: null, podium: null };
const round = (over: Partial<RoundResult>): RoundResult => ({
  status: 'CORRECT', passed: 1, total: 1, basePoints: 850, streakBonus: 200, points: 1050, streak: 3, score: 2905, rank: 2, rankChange: 3,
  nextNickname: 'Madina', pointsToNext: 215, pointsMode: 'STANDARD', answer: null, correctAnswers: null, ...over,
});
const answer = (status: Answer['status'], over: Partial<Answer> = {}): Answer =>
  ({ gameId: 'g', taskId: 't', index: 0, code: 'x', auto: false, status, ...over });
const show = (value: RoundResult, sent: Answer | null = null) => render(<Result round={value} me={me} answer={sent} />).container;

describe('Result', () => {
  it("to'g'ri javob: ball tarkibi, o'rin va keyingisigacha masofa", () => {
    const page = show(round({}));
    expect(page.textContent).toContain('+1\u00a0050 ball');
    expect(page.textContent).toContain('Ketma-ket 3 ta uchun200');
    expect(page.textContent).toContain("1-o'ringa 215 ball qoldi");
    expect(screen.getByText("3 pog'ona yuqori")).toBeTruthy();
    expect(document.body.dataset['fon']).toBe('ok');
  });

  it("taxallus faqat matn bo'lib chiqadi", () => {
    const page = show(round({}));
    expect(page.textContent).toContain('<b>Sevara</b>, jami');
  });

  it("tekshirib bo'lmagan javob jazo bo'lib ko'rinmaydi", () => {
    const page = show(round({ status: 'UNGRADED', passed: 0, points: 0, basePoints: 0, streakBonus: 0 }));
    expect(screen.getByRole('heading', { name: "Tekshirib bo'lmadi" })).toBeTruthy();
    expect(screen.getByText('Seriyangiz saqlandi')).toBeTruthy();
    // Ball berilmagani yashirilmaydi, lekin ayb o'quvchida emasligi aytiladi
    expect(page.textContent).toContain('Bu savolga ball berilmadi, lekin bu sizning xatoyingiz emas.');
    expect(document.body.dataset['fon']).toBe('calm');
  });

  it("yozilmagan va yetib bormagan javob boshqa-boshqa tushuntiriladi", () => {
    const missing = round({ status: 'MISSING', points: 0 });
    expect(show(missing).textContent).toContain('Kod yozilmagani uchun yuborilmadi');
    cleanup();
    expect(show(missing, answer('rejected')).textContent).toContain('Javobingiz vaqtida yetib bormadi');
  });

  it("test savoli: to'g'ri javobning matni va o'rin har natijada", () => {
    const choice = { answer: 0, correctAnswers: [{ index: 1, text: 'tuple' }], total: 1 };
    const wrong = show(round({ ...choice, status: 'WRONG', passed: 0, points: 0, basePoints: 0, streakBonus: 0, streak: 0 }));
    expect(wrong.textContent).toContain("To'g'ri javobB: tuple");
    expect(wrong.textContent).toContain("2-o'rin");
    expect(wrong.textContent).not.toMatch(/testlar|Yechim/);
    cleanup();
    const right = show(round({ ...choice, answer: 1, pointsMode: 'DOUBLE', basePoints: 1700, points: 1900 }));
    expect(right.textContent).toContain('JavobingizB: tuple');
    expect(right.textContent).toContain('Tezlik uchun, 2 baravar1\u00a0700');
    cleanup();
    const missing = show(round({ ...choice, answer: null, status: 'MISSING', points: 0 }));
    expect(missing.textContent).toContain('Vaqt ichida javob tanlanmadi.');
    cleanup();
    const free = show(round({ ...choice, answer: 1, pointsMode: 'NONE', points: 0, basePoints: 0, streakBonus: 0 }));
    expect(free.textContent).toContain('Ballsiz savol');
    expect(free.textContent).not.toContain('Tezlik');
  });

  it('ballar teng', () => {
    expect(show(round({ pointsToNext: 0 })).textContent).toContain("1-o'rin bilan ballar teng");
  });
});

describe('Final', () => {
  const podium = { rank: 6, score: 6340, players: 25, pointsToNext: 565 };
  it("shohsupadan pastda ham o'rin va masofa ko'rinadi", () => {
    const { container } = render(<Final me={me} podium={podium} onHome={vi.fn<() => void>()} />);
    expect(container.textContent).toContain("5-o'ringa 565 ball yetmadi");
    expect(container.querySelector('.confetti')).toBeNull();
  });

  it("internet uzilgan bo'lsa ballar saqlangani aytiladi", () => {
    render(<OnlineContext value={false}><Final me={me} podium={null} onHome={vi.fn<() => void>()} /></OnlineContext>);
    expect(screen.getByText(/Ballaringiz saqlangan/)).toBeTruthy();
    expect(screen.getByText('Internet uzildi. Qayta ulanmoqda')).toBeTruthy();
  });
});

describe('sentText', () => {
  const base = { online: true, grading: true, delayed: false, submitted: false, answer: null };
  it.each<[string, Partial<Parameters<typeof sentText>[0]>, string]>([
    ['vaqt bor', { grading: false, submitted: true }, 'Javob yuborildi'],
    ['tekshirilmoqda', { submitted: true, answer: answer('delivered') }, 'Kod tekshirilmoqda'],
    ["o'zi yuborilgan", { answer: answer('delivered', { auto: true }) }, 'Vaqt tugadi'],
    ['kechikdi', { submitted: true, delayed: true }, 'Tekshiruv kechikyapti'],
    ["javob serverda, internet yo'q", { submitted: true, online: false }, 'Natija kutilmoqda'],
    ["javob telefonda, internet yo'q", { answer: answer('pending'), online: false }, 'Javob hali yuborilmadi'],
    ["yo'lda", { answer: answer('pending') }, 'Javob yuborilmoqda'],
    ['yozilmagan', {}, 'Vaqt tugadi'],
  ])('%s', (_, over, title) => expect(sentText({ ...base, ...over })[1]).toBe(title));

  it("test savolida kod ham, tekshiruvchi ham tilga olinmaydi", () => {
    for (const over of [{ submitted: true }, { answer: answer('pending') }, { answer: answer('pending'), online: false }, {}, { delayed: true, submitted: true }]) {
      expect(sentText({ ...base, ...over, choice: true }).join(' ')).not.toMatch(/[Kk]od|testlar|[Tt]ekshir/);
    }
  });

  it("kechikkan tekshiruvda ball va'da qilinmaydi: tekshirilmasa 0 ball, faqat seriya qoladi", () => {
    const [, , text] = sentText({ ...base, submitted: true, delayed: true });
    expect(text).toContain('seriyangiz saqlanadi');
    expect(text).not.toMatch(/ball/);
  });
});
