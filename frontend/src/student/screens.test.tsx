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
  nextNickname: 'Madina', pointsToNext: 215, ...over,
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

  it("kechikkan tekshiruvda ball va'da qilinmaydi: tekshirilmasa 0 ball, faqat seriya qoladi", () => {
    const [, , text] = sentText({ ...base, submitted: true, delayed: true });
    expect(text).toContain('seriyangiz saqlanadi');
    expect(text).not.toMatch(/ball/);
  });
});
