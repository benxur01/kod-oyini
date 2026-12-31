import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { ApiError, NetworkError } from '../api/http';
import type { Command, GameSettings } from '../api/types';
import type { GameState, Host } from '../game/model';
import type { HostAction } from './api';
import { GamePage } from './GamePage';

/** Javob va GET /state ataylab kechiktiriladi, yangi bosqich esa hodisadagidek alohida keladi (`show`). */
const { api, navigate, room, game } = vi.hoisted(() => ({
  api: { command: vi.fn<(id: string, action: HostAction, body: Command) => Promise<void>>(), kick: vi.fn<(id: string, player: string) => Promise<void>>(),
    lock: vi.fn<() => Promise<void>>() },
  navigate: vi.fn<(path: string) => void>(),
  room: { changeSettings: vi.fn<(id: string, settings: GameSettings) => Promise<void>>(), mutate: vi.fn<() => void>() },
  game: { state: null as GameState | null, refresh: vi.fn<() => Promise<void>>() },
}));
vi.mock('./api', () => ({ teacherApi: api }));
vi.mock('./rooms', () => ({ changeSettings: room.changeSettings, useOpenRoom: () => ({ mutate: room.mutate, isPending: false, isError: false }) }));
vi.mock('react-router', () => ({ useNavigate: () => navigate }));
vi.mock('@tanstack/react-query', () => ({ useQuery: () => ({}) }));
vi.mock('qrcode', () => ({ create: () => ({ modules: { size: 1, data: [1] } }) }));
vi.mock('../lib/sound', () => ({ play: () => {}, useMuted: () => [false, () => {}] }));
vi.mock('../game/useGame', () => {
  const client = { refresh: () => game.refresh(), clock: { now: () => 0 } };
  return { useGame: () => ({ client, state: game.state, online: true, error: null }), useServerNow: () => 0 };
});

function later() {
  let done = () => {};
  let fail: (error: unknown) => void = () => {};
  const promise = new Promise<void>((resolve, reject) => { done = resolve; fail = reject; });
  return { promise, done: () => act(async () => done()), fail: (error: unknown) => act(async () => fail(error)) };
}

const settings: GameSettings = { showText: true, shuffleTasks: false, shuffleAnswers: false, autoplay: false, giveNicknames: false };
const winner = { rank: 1, nickname: 'Ali', score: 900 };
const host: Host = {
  players: ['1', '2'].map(id => ({ id, nickname: `Ism ${id}`, ready: true, connected: true, score: 0 })), submitted: 0, graded: 0, delayed: false, reveal: null,
  scoreboard: null, podium: null, joinCode: null, joinAddress: null, judgeWorking: true, settings, nextAt: null, quizId: 'q',
};
const at = (status: GameState['status'], index = 0, over: Partial<Host> = {}): GameState => ({
  gameId: 'g', quizTitle: 'Klass', pin: '482913', status, index, total: 3, locked: false, startsAt: null, endsAt: null, title: 'Bank', intro: null, task: null,
  hasCode: false, seq: 1, phaseSeq: 1, me: null, host: { ...host, ...over },
});
const podium = (scores: number[] = []) => at('PODIUM', 0, { podium: { top: scores.map(score => ({ ...winner, score })) } as Host['podium'] });

let page: ReturnType<typeof render>;
const open = (state: GameState) => { game.state = state; page = render(<GamePage gameId="g" />); };
const show = (state: GameState) => { game.state = state; page.rerender(<GamePage gameId="g" />); };
const button = (name: string) => screen.getByRole('button', { name });
const press = (name: string) => userEvent.click(button(name));
const dialog = () => within(screen.getByRole('dialog'));
const sent = () => api.command.mock.calls.map(([, action, { expectedStatus, expectedIndex }]) => `${action} ${expectedStatus}:${expectedIndex}`);

beforeEach(() => {
  sessionStorage.clear();
  vi.clearAllMocks();
  game.refresh.mockResolvedValue();
});
afterEach(cleanup);

it("yangi bosqich javobdan oldin kelsa, undagi birinchi bosish yuboriladi", async () => {
  const next = later();
  api.command.mockReturnValueOnce(next.promise).mockResolvedValue();
  open(at('SCOREBOARD', 2));
  await press("G'oliblarni ko'rsatish");
  show(podium());
  await press("O'yinni yakunlash");
  expect(sent()).toEqual(['next SCOREBOARD:2', 'end PODIUM:0']);
  expect(navigate).toHaveBeenCalledExactlyOnceWith('/oqituvchi');
  await next.done();
});

it("reytingda oynadan yakunlash ham eski javobni kutmaydi", async () => {
  api.command.mockReturnValueOnce(later().promise).mockResolvedValue();
  open(at('REVEAL'));
  await press('Reytingni ochish');
  show(at('SCOREBOARD'));
  expect(button('Keyingi savol').getAttribute('aria-disabled')).toBeNull();
  await press("O'yinni yakunlash");
  await userEvent.click(dialog().getByRole('button', { name: "O'yinni yakunlash" }));
  expect(sent()).toEqual(['next REVEAL:0', 'end SCOREBOARD:0']);
});

it("bosqich almashmaguncha ikkala buyruq tugmasi ham kutayotganini ko'rsatadi, fokus joyida qoladi", async () => {
  const [next, state] = [later(), later()];
  api.command.mockReturnValue(next.promise);
  game.refresh.mockReturnValue(state.promise);
  open(at('SCOREBOARD'));
  await press('Keyingi savol');
  const [main, end] = [button('Keyingi savol'), button("O'yinni yakunlash")];
  expect(main.getAttribute('aria-busy')).toBe('true');
  expect(end.getAttribute('aria-disabled')).toBe('true');
  expect(end.getAttribute('aria-busy')).toBeNull();
  expect(document.activeElement).toBe(main);
  await userEvent.click(end);
  await userEvent.click(main);
  expect(screen.queryByRole('dialog')).toBeNull();
  // Hodisa yo'qolgan bo'lsa yangi bosqich shu so'rovda keladi, ungacha eski ekrandan bosib bo'lmaydi
  await next.done();
  expect(main.getAttribute('aria-disabled')).toBe('true');
  await state.done();
  expect(main.getAttribute('aria-disabled')).toBeNull();
  expect(end.getAttribute('aria-disabled')).toBeNull();
  expect(sent()).toHaveLength(1);
});

it("buyruq o'tmasa xato ko'rinadi va holat so'rovi osilib qolsa ham darhol qayta bosiladi", async () => {
  api.command.mockRejectedValueOnce(new NetworkError('yo\'l')).mockReturnValue(later().promise);
  open(at('SCOREBOARD'));
  game.refresh.mockReturnValue(later().promise);
  await press('Keyingi savol');
  expect(screen.getByText(/Internet uzildi/)).toBeTruthy();
  await press('Keyingi savol');
  expect(sent()).toHaveLength(2);
});

it("eskirgan ekrandan bosilsa xato chiqmaydi, yangi holat kelguncha tugma kutadi", async () => {
  api.command.mockRejectedValue(new ApiError(409, 'WRONG_PHASE', 'Bosqich almashgan'));
  open(at('SCOREBOARD'));
  const state = later();
  game.refresh.mockReturnValue(state.promise);
  await press('Keyingi savol');
  expect(button('Keyingi savol').getAttribute('aria-busy')).toBe('true');
  expect(screen.queryByText('Bosqich almashgan')).toBeNull();
  await state.done();
  expect(button('Keyingi savol').getAttribute('aria-busy')).toBeNull();
});

it("qulf va avtomatik davom etish keyingi bosqichni to'xtatmaydi", async () => {
  room.changeSettings.mockReturnValue(later().promise);
  api.command.mockResolvedValue();
  open(at('REVEAL'));
  await press('Avtomatik davom etishni yoqish');
  expect(button('Avtomatik davom etishni yoqish').getAttribute('aria-busy')).toBe('true');
  await press('Reytingni ochish');
  expect(sent()).toEqual(['next REVEAL:0']);
});

it("shohsupadan ketish holat so'rovini kutmaydi, o'tmasa tugmalar qaytadi", async () => {
  const end = later();
  api.command.mockReturnValueOnce(end.promise).mockResolvedValue();
  open(podium());
  game.refresh.mockReturnValue(later().promise);
  await press("Hisobotni ko'rish");
  // O'yin tugagani hodisada keldi, javob esa hali yo'q: tanlangan yo'l joyida, boshqasiga bosib bo'lmaydi
  show({ ...podium(), status: 'FINISHED' });
  expect(button("Hisobotni ko'rish").getAttribute('aria-busy')).toBe('true');
  expect(button("O'yinlarim")).toHaveProperty('disabled', true);
  show(podium());
  await end.fail(new NetworkError('yo\'l'));
  expect(button("Hisobotni ko'rish").getAttribute('aria-busy')).toBeNull();
  expect(navigate).not.toHaveBeenCalled();
  await press("O'yinni yakunlash");
  expect(navigate).toHaveBeenCalledExactlyOnceWith('/oqituvchi');
});

it("ikki marta bosishning ikkinchisi yangi bosqichga o'tmaydi, alohida bosish o'tadi", async () => {
  api.command.mockResolvedValue();
  open(at('REVEAL'));
  await act(async () => { fireEvent.click(button('Reytingni ochish'), { detail: 1 }); });
  show(at('SCOREBOARD'));
  await act(async () => { fireEvent.click(button('Keyingi savol'), { detail: 2 }); });
  expect(sent()).toEqual(['next REVEAL:0']);
  await act(async () => { fireEvent.click(button('Keyingi savol'), { detail: 1 }); });
  expect(sent()).toEqual(['next REVEAL:0', 'next SCOREBOARD:0']);
});

it("g'olibni ikki marta bosib ochish o'yinni yakunlab yubormaydi", async () => {
  api.command.mockResolvedValue();
  open(podium([900, 700]));
  await act(async () => { fireEvent.click(button("G'olibni ochish"), { detail: 1 }); });
  await act(async () => { fireEvent.click(button("O'yinni yakunlash"), { detail: 2 }); });
  expect(sent()).toEqual([]);
  await press("O'yinni yakunlash");
  expect(sent()).toEqual(['end PODIUM:0']);
});

it("lobbida ketma-ket ikki o'quvchi chiqariladi, birinchisining javobi kelmagan bo'lsa ham", async () => {
  api.kick.mockReturnValue(later().promise);
  open(at('LOBBY', -1));
  for (const id of ['1', '2']) {
    await press(`Ism ${id}, tayyor. Chiqarish`);
    await userEvent.click(dialog().getByRole('button', { name: 'Chiqarish' }));
  }
  expect(api.kick.mock.calls).toEqual([['g', '1'], ['g', '2']]);
  expect(button('Ism 1, tayyor. Chiqarish').getAttribute('aria-disabled')).toBe('true');
});

it("sozlama saqlanguncha kalitlar kutayotganini ko'rsatadi: ikkinchisi birinchisini qaytarib qo'ymasin", async () => {
  const save = later();
  room.changeSettings.mockReturnValue(save.promise);
  open(at('LOBBY', -1));
  await press('Xona sozlamalari');
  const switches = screen.getAllByRole('switch');
  await userEvent.click(switches[1]!);
  expect(switches.map(item => item.getAttribute('aria-disabled'))).toEqual(Array(5).fill('true'));
  expect(document.activeElement).toBe(switches[1]);
  await userEvent.click(switches[2]!);
  expect(room.changeSettings).toHaveBeenCalledTimes(1);
  await save.done();
  expect(switches[2]!.getAttribute('aria-disabled')).toBeNull();
});
