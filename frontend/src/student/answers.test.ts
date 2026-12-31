import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError, NetworkError } from '../api/http';
import type { SubmissionInput } from '../api/types';
import { safeStorage } from '../lib/storage';
import { AnswerBox, shouldAutoSend, type AutoSendInput } from './answers';
import { clearGame, clearPlayer, loadAnswer, loadCode, loadPlayer, saveCode, savePlayer, type Answer } from './storage';

const store = safeStorage(() => localStorage);
beforeEach(() => localStorage.clear());

describe('shouldAutoSend', () => {
  const base: AutoSendInput = { status: 'QUESTION', endsAt: 1_000, now: 1_000, answered: false, code: 'x = 5', starter: 'x = 0' };
  it.each<[string, Partial<AutoSendInput>, boolean]>([
    ['vaqt tugadi', {}, true],
    ['vaqt hali bor', { now: 999 }, false],
    ["o'qituvchi savolni yopdi", { status: 'GRADING', now: 0 }, true],
    ['javob berilgan', { answered: true }, false],
    ["boshlang'ich kod tegilmagan", { code: 'x = 0\n' }, false],
    ["hammasi o'chirilgan", { code: ' \n' }, false],
    ['natija ochilgan', { status: 'REVEAL', endsAt: null }, false],
    ['sanoq', { status: 'COUNTDOWN', endsAt: null }, false],
  ])('%s', (_, over, expected) => expect(shouldAutoSend({ ...base, ...over })).toBe(expected));
});

describe('AnswerBox', () => {
  const question = { taskId: 't1', index: 0 };
  const post = vi.fn<(body: SubmissionInput) => Promise<void>>();
  const onSettled = vi.fn<(answer: Answer) => void>();
  const create = () => new AnswerBox({ gameId: 'g', store, post, onSettled });
  const settle = () => vi.advanceTimersByTimeAsync(0);
  beforeEach(() => {
    vi.useFakeTimers();
    post.mockReset().mockResolvedValue();
    onSettled.mockReset();
  });
  afterEach(() => vi.useRealTimers());

  it('ikki marta bosilsa ham bitta javob ketadi', async () => {
    const box = create();
    box.submit(question, 'birinchi', false);
    box.submit(question, 'ikkinchi', true);
    await settle();
    expect(post.mock.calls).toEqual([[{ gameTaskId: 't1', code: 'birinchi' }]]);
    expect(box.getAnswer()?.status).toBe('delivered');
    expect(onSettled).toHaveBeenCalledOnce();
  });

  it("test savoli: ikkinchi bosish (boshqa javob) hech qachon ketmaydi, sahifa yangilansa ham", async () => {
    post.mockRejectedValueOnce(new NetworkError());
    const box = create();
    box.choose(question, 2);
    box.choose(question, 0);
    await settle();
    box.stop();
    expect(loadAnswer(store, 'g')).toMatchObject({ choice: 2, status: 'pending' });
    const after = create();
    after.choose(question, 1);
    await after.flush();
    expect(post.mock.calls).toEqual([[{ gameTaskId: 't1', answer: 2 }], [{ gameTaskId: 't1', answer: 2 }]]);
    expect(after.getAnswer()?.status).toBe('delivered');
  });

  it("o'tkazib yuborishda kod yuborilmaydi", async () => {
    create().submit(question, null, false);
    await settle();
    expect(post).toHaveBeenCalledWith({ gameTaskId: 't1', skip: true });
  });

  it("internet bo'lmasa saqlanadi va qayta uriniladi", async () => {
    post.mockRejectedValueOnce(new NetworkError()).mockRejectedValueOnce(new ApiError(502, 'INTERNAL', ''));
    const box = create();
    box.submit(question, 'kod', false);
    await settle();
    expect(box.getAnswer()?.status).toBe('pending');
    expect(loadAnswer(store, 'g')).toMatchObject({ code: 'kod', status: 'pending' });
    await vi.advanceTimersByTimeAsync(2_000);
    expect(post).toHaveBeenCalledTimes(3);
    expect(box.getAnswer()?.status).toBe('delivered');
  });

  /** Serverdagi chegara: 10 soniyada 10 ta (RateLimiter). */
  it("server \"ko'p urinish\" desa javob tashlanmaydi, oyna tugagach yetib boradi", async () => {
    const opensAt = Date.now() + 9_500;
    post.mockImplementation(() => Date.now() < opensAt ? Promise.reject(new ApiError(429, 'RATE_LIMITED', '', {}, 10)) : Promise.resolve());
    const box = create();
    box.submit(question, 'kod', true);
    await vi.advanceTimersByTimeAsync(9_000);
    expect(box.getAnswer()).toMatchObject({ code: 'kod', status: 'pending' });
    expect(loadAnswer(store, 'g')).toMatchObject({ code: 'kod', status: 'pending' });
    expect(post.mock.calls.length).toBeLessThanOrEqual(10);
    await vi.advanceTimersByTimeAsync(1_000);
    expect(box.getAnswer()?.status).toBe('delivered');
    expect(onSettled).toHaveBeenCalledOnce();
  });

  it("sahifa yangilansa kutib turgan javob yuboriladi", async () => {
    post.mockRejectedValueOnce(new NetworkError());
    const before = create();
    before.submit(question, 'kod', false);
    await settle();
    before.stop();
    const after = create();
    await after.flush();
    expect(post).toHaveBeenLastCalledWith({ gameTaskId: 't1', code: 'kod' });
    expect(after.getAnswer()?.status).toBe('delivered');
  });

  it("server kech dedi: qayta urinilmaydi", async () => {
    post.mockRejectedValue(new ApiError(409, 'TOO_LATE', ''));
    const box = create();
    box.submit(question, 'kod', true);
    await vi.advanceTimersByTimeAsync(10_000);
    expect(post).toHaveBeenCalledOnce();
    expect(box.getAnswer()?.status).toBe('rejected');
  });

  it("yangi savol ochilsa eski javob to'xtaydi, yangisi ketadi", async () => {
    post.mockRejectedValueOnce(new NetworkError());
    const box = create();
    box.submit(question, 'eski', false);
    await settle();
    box.forgetOthers('t2');
    expect(box.getAnswer()?.status).toBe('rejected');
    box.submit({ taskId: 't2', index: 1 }, 'yangi', false);
    await vi.advanceTimersByTimeAsync(5_000);
    expect(post.mock.calls.map(([body]) => body.code)).toEqual(['eski', 'yangi']);
  });

  it("eski javob yo'lda turganda yangisi yuborilsa, u navbatini kutadi", async () => {
    let finish = () => {};
    post.mockImplementationOnce(() => new Promise(done => { finish = done; }));
    const box = create();
    box.submit(question, 'eski', false);
    box.submit({ taskId: 't2', index: 1 }, 'yangi', false);
    expect(post).toHaveBeenCalledOnce();
    finish();
    await settle();
    expect(post.mock.calls.map(([body]) => body.code)).toEqual(['eski', 'yangi']);
    expect(box.getAnswer()).toMatchObject({ taskId: 't2', status: 'delivered' });
  });
});

describe("telefondagi ma'lumot", () => {
  const player = (gameId: string) => ({ gameId, playerId: 'p', nickname: 'Sevara', token: 'x', pin: '111111' });

  it("kod o'yin va savol bo'yicha alohida saqlanadi", () => {
    saveCode(store, 'g', 't1', 'bir');
    saveCode(store, 'g', 't2', 'ikki');
    expect([loadCode(store, 'g', 't1'), loadCode(store, 'g', 't2'), loadCode(store, 'h', 't1')]).toEqual(['bir', 'ikki', null]);
  });

  it("o'yin tugasa kodlar o'chadi, o'quvchi qoladi", () => {
    savePlayer(store, player('g'));
    saveCode(store, 'g', 't1', 'bir');
    clearGame(store);
    expect(loadCode(store, 'g', 't1')).toBeNull();
    expect(loadPlayer(store)?.gameId).toBe('g');
    clearPlayer(store);
    expect(localStorage.length).toBe(0);
  });

  it("boshqa o'yinga kirilsa eskisi almashadi", () => {
    savePlayer(store, player('g'));
    saveCode(store, 'g', 't1', 'bir');
    savePlayer(store, player('h'));
    expect(loadPlayer(store)?.gameId).toBe('h');
    expect(loadCode(store, 'g', 't1')).toBeNull();
  });

  it("localStorage ishlamasa xotirada saqlanadi", () => {
    const broken = safeStorage(() => { throw new Error('taqiqlangan'); });
    saveCode(broken, 'g', 't1', 'bir');
    expect(loadCode(broken, 'g', 't1')).toBe('bir');
    clearGame(broken);
    expect(loadCode(broken, 'g', 't1')).toBeNull();
  });
});
