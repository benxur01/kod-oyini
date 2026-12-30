import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { StateResponse } from '../api/types';
import { GameClient } from './client';

const stomp = vi.hoisted(() => ({ onConnect: (): void => undefined }));
vi.mock('@stomp/stompjs', () => ({
  ReconnectionTimeMode: { EXPONENTIAL: 1 },
  Client: class {
    constructor(config: { onConnect(): void }) { stomp.onConnect = config.onConnect; }
    activate() { /* ulanishni test boshqaradi */ }
    deactivate() { return Promise.resolve(); }
    subscribe() { /* hodisa kelmaydi */ }
  },
}));

beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { vi.useRealTimers(); });

/** Server endi yongan va band: obuna 5 soniyada kuchga kirdi, shu orada ketgan hodisa kelmadi. */
it("ulangandan keyin holat 2 va 8 soniyada yana solishtiriladi, keyin odatdagi oraliqda", async () => {
  const state = {
    gameId: 'g', quizTitle: 'Klass', pin: '482913', status: 'REVEAL', index: 0, total: 2, locked: false, startsAt: null, endsAt: null,
    task: null, seq: 5, me: null, host: null,
  };
  const fetchState = vi.fn<() => Promise<StateResponse>>(() => Promise.resolve({ ...state, serverTime: new Date().toISOString() } as StateResponse));
  const client = new GameClient({ gameId: 'g', channels: ['game'], headers: () => Promise.resolve({}), fetchState, recheckEvery: 20_000 });
  client.start();
  stomp.onConnect();
  await vi.advanceTimersByTimeAsync(1_000);
  const before = fetchState.mock.calls.length;
  const callsAfter = async (ms: number) => {
    await vi.advanceTimersByTimeAsync(ms);
    return fetchState.mock.calls.length - before;
  };

  expect(await callsAfter(1_500)).toBe(1);
  expect(await callsAfter(4_500)).toBe(1);
  expect(await callsAfter(1_500)).toBe(2);
  expect(await callsAfter(18_000)).toBe(2);
  expect(await callsAfter(3_000)).toBe(3);
  client.stop();
});
