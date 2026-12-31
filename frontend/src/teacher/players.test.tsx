import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { GameSettings, HostPlayer } from '../api/types';
import type { GameState } from '../game/model';
import type { Controls, StageProps } from './GamePage';
import { Lobby } from './Lobby';
import { PlayersDialog } from './PlayersDialog';

const api = vi.hoisted(() => ({ kickAll: vi.fn<(id: string, ids: string[]) => Promise<void>>(), lock: vi.fn<(id: string, locked: boolean) => Promise<void>>(),
  settings: vi.fn<(id: string, settings: GameSettings) => Promise<void>>() }));
vi.mock('./api', () => ({ teacherApi: api }));
vi.mock('qrcode', () => ({ create: (text: string) => { qr.text = text; return { modules: { size: 1, data: [1] } }; } }));
const qr = { text: '' };
afterEach(cleanup);

const player = (id: string, over: Partial<HostPlayer> = {}): HostPlayer =>
  ({ id, nickname: `Ism ${id}`, ready: true, connected: true, score: 700, ...over });
const state = (over: Partial<GameState> = {}, host: Partial<NonNullable<GameState['host']>> = {}): GameState => ({
  gameId: 'g', quizTitle: 'Klass', pin: '482913', status: 'QUESTION', index: 0, total: 2, locked: false, startsAt: 0, endsAt: 1, title: 'Bank', intro: null, hasCode: true,
  task: { id: 't', type: 'CODE', points: 'STANDARD', title: 'Bank', statement: 'shart', starterCode: '', sampleCheck: 'MAXFIY', sampleOutput: 'MAXFIY', timeLimitSeconds: 60 },
  seq: 1, phaseSeq: 1, me: null,
  host: {
    players: [player('1'), player('2', { connected: false }), player('3')], submitted: 1, graded: 0, delayed: false, reveal: null, scoreboard: null,
    podium: null, joinCode: 'KOD', joinAddress: 'https://oyin.example', judgeWorking: true, settings: { showText: true, shuffleTasks: false, shuffleAnswers: false, autoplay: false, giveNicknames: false }, nextAt: null, quizId: 'q', ...host,
  },
  ...over,
});
const send = vi.fn<Controls['send']>(() => Promise.resolve(true));
const controls: Controls = { moving: null, busy: [], failure: '', send, run: async (_, work) => { await work(); return true; } };

describe('PlayersDialog', () => {
  const open = (value = state()) => render(<PlayersDialog state={value} controls={controls} onClose={vi.fn<() => void>()} />);

  it("faqat taxalluslar ko'rinadi: ball, kod va kim yuborgani yo'q", () => {
    open();
    const text = screen.getByRole('dialog').textContent;
    expect(text).toContain('Ism 1');
    expect(text).toContain('Uzilgan');
    expect(text).not.toMatch(/700|MAXFIY|yubor/);
  });

  it("bir nechtasi tanlab chiqariladi, avval so'raladi", async () => {
    api.kickAll.mockResolvedValue();
    const user = userEvent.setup();
    open();
    expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Chiqarish' }).disabled).toBe(true);
    await user.click(screen.getByLabelText(/Hammasi/));
    await user.click(screen.getByLabelText('Ism 1'));
    await user.click(screen.getByRole('button', { name: 'Chiqarish (2)' }));
    expect(api.kickAll).not.toHaveBeenCalled();
    const question = within(screen.getByRole('dialog', { name: "2 o'quvchi chiqarilsinmi?" }));
    await user.click(question.getByRole('button', { name: 'Chiqarish' }));
    expect(api.kickAll).toHaveBeenCalledExactlyOnceWith('g', ['2', '3']);
    expect(screen.getByRole('button', { name: 'Chiqarish' })).toBeTruthy();
  });

  it("bittasini chiqarish tanlovga tegmaydi, fikridan qaytsa ro'yxat joyida", async () => {
    const user = userEvent.setup();
    open();
    await user.click(screen.getByLabelText('Ism 1'));
    await user.click(screen.getByRole('button', { name: 'Ism 3: chiqarish' }));
    await user.click(within(screen.getByRole('dialog', { name: 'Ism 3 chiqarilsinmi?' })).getByRole('button', { name: 'Qoldirish' }));
    expect(screen.getByRole<HTMLInputElement>('checkbox', { name: 'Ism 1' }).checked).toBe(true);
    expect(screen.getByRole('button', { name: 'Chiqarish (1)' })).toBeTruthy();
  });

  it("xonani shu yerdan ham qulflash mumkin", async () => {
    api.lock.mockResolvedValue();
    open();
    await userEvent.click(screen.getByRole('button', { name: 'Xonani qulflash' }));
    expect(api.lock).toHaveBeenCalledExactlyOnceWith('g', true);
  });
});

describe('Lobby', () => {
  const open = (host: Parameters<typeof state>[1] = {}) => render(<Lobby {...{ state: state({ status: 'LOBBY', index: -1 }, host), controls,
    onLeave: vi.fn<() => void>(), onReport: vi.fn<() => void>(), onPlayers: vi.fn<() => void>() } as unknown as StageProps} />);

  it("manzil va QR serverdagi sayt manzilidan, bo'lmasa sahifanikidan", () => {
    open();
    expect(screen.getByText('oyin.example')).toBeTruthy();
    expect(qr.text).toBe('https://oyin.example/?pin=482913&kod=KOD');
    cleanup();
    open({ joinAddress: null });
    expect(screen.getByText(location.host)).toBeTruthy();
    expect(qr.text).toBe(`${location.origin}/?pin=482913&kod=KOD`);
  });

  it("tekshiruvchi ishlamasa boshlashdan oldin ogohlantiradi", async () => {
    const user = userEvent.setup();
    open({ judgeWorking: false });
    expect(screen.getAllByText('Kod tekshiruvchi ishlamayapti')).toHaveLength(1);
    await user.click(screen.getByRole('button', { name: "O'yinni boshlash" }));
    expect(send).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Kutish' }));
    await user.click(screen.getByRole('button', { name: "O'yinni boshlash" }));
    await user.click(screen.getByRole('button', { name: 'Baribir boshlash' }));
    expect(send).toHaveBeenCalledExactlyOnceWith('start');
  });

  it("tekshiruvchi ishlasa darhol boshlanadi", async () => {
    send.mockClear();
    open();
    expect(screen.getByText('Tekshiruvchi ishlayapti')).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: "O'yinni boshlash" }));
    expect(send).toHaveBeenCalledExactlyOnceWith('start');
  });

  it("kod savoli bo'lmasa Python ham, tekshiruvchi ham tilga olinmaydi, boshlash ogohlantirmaydi", async () => {
    const user = userEvent.setup();
    send.mockClear();
    const value = state({ status: 'LOBBY', index: -1, task: null, hasCode: false }, { players: [player('1', { ready: false })], judgeWorking: true });
    render(<Lobby client={{} as StageProps['client']} state={value} controls={controls} onLeave={vi.fn<() => void>()} onReport={vi.fn<() => void>()} onPlayers={vi.fn<() => void>()} />);
    expect(document.body.textContent).not.toMatch(/Python|ekshiruvchi/);
    expect(screen.getByRole('button', { name: 'Ism 1, tayyor. Chiqarish' })).toBeTruthy();
    await user.click(screen.getByRole('button', { name: "O'yinni boshlash" }));
    expect(send).toHaveBeenCalledWith('start');
  });

  it("taxallusni sayt bersa, buni QR havolasining o'zi aytadi", () => {
    open({ settings: { showText: true, shuffleTasks: false, shuffleAnswers: false, autoplay: false, giveNicknames: true } });
    expect(qr.text).toBe('https://oyin.example/?pin=482913&kod=KOD&ism=sayt');
  });

  it('QR bosilsa kattalashadi, Esc yopadi', async () => {
    const user = userEvent.setup();
    open();
    await user.click(screen.getByRole('button', { name: /Skaner qiling/ }));
    expect(screen.getByRole('dialog', { name: 'oyin.example, PIN 482 913' })).toBeTruthy();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it("sozlama almashsa hammasi birga yuboriladi va brauzerda eslab qolinadi", async () => {
    const user = userEvent.setup();
    api.settings.mockResolvedValue();
    open();
    await user.click(screen.getByRole('button', { name: 'Xona sozlamalari' }));
    const switches = screen.getAllByRole<HTMLInputElement>('switch');
    expect(switches.map(({ checked }) => checked)).toEqual([true, false, false, false, false]);
    await user.click(screen.getByRole('switch', { name: 'Javoblar tartibini aralashtirish' }));
    expect(api.settings).toHaveBeenCalledExactlyOnceWith('g', { showText: true, shuffleTasks: false, shuffleAnswers: true, autoplay: false, giveNicknames: false });
  });
});
