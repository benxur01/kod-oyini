import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { RunRequest, WorkerMessage } from './protocol';
import { Python, TOO_LONG } from './python';

class FakeWorker {
  onmessage: ((event: MessageEvent) => void) | null = null;
  onerror: (() => void) | null = null;
  sent: RunRequest[] = [];
  terminate = vi.fn<() => void>();
  postMessage(request: RunRequest) { this.sent.push(request); }
  say(message: WorkerMessage) { this.onmessage?.({ data: message } as MessageEvent); }
}

let workers: FakeWorker[];
let python: Python;
beforeEach(() => {
  vi.useFakeTimers();
  workers = [];
  python = new Python(() => {
    const worker = new FakeWorker();
    workers.push(worker);
    return worker as unknown as Worker;
  });
});
afterEach(() => vi.useRealTimers());

const answer = (output: string): WorkerMessage => ({ type: 'result', result: { output, error: '', line: 0 } });

describe('Python', () => {
  it("yuklanguncha kutadi va kodlarni bittalab ishga tushiradi", async () => {
    const first = python.run('x = 1  \n\n', 'print(x)');
    const second = python.run('y', '');
    expect(workers[0]!.sent).toEqual([]);
    workers[0]!.say({ type: 'ready' });
    expect(workers[0]!.sent).toEqual([{ source: 'x = 1\n', full: 'x = 1\nprint(x)' }]);
    workers[0]!.say(answer('1'));
    expect(await first).toMatchObject({ output: '1' });
    expect(workers[0]!.sent).toHaveLength(2);
    workers[0]!.say(answer('2'));
    expect(await second).toMatchObject({ output: '2' });
  });

  it("5 soniyada javob bermasa worker almashtiriladi va navbat davom etadi", async () => {
    const stuck = python.run('sikl', '');
    const next = python.run('keyingi', '');
    workers[0]!.say({ type: 'ready' });
    vi.advanceTimersByTime(5_000);
    expect(await stuck).toEqual({ output: '', error: TOO_LONG, line: 0 });
    expect(workers[0]!.terminate).toHaveBeenCalled();
    expect(python.getStatus()).toBe('loading');
    workers[1]!.say({ type: 'ready' });
    workers[1]!.say(answer('ok'));
    expect(await next).toMatchObject({ output: 'ok' });
  });

  it("yuklanmasa kutayotganlar osilib qolmaydi, qayta yuklash mumkin", async () => {
    const job = python.run('x', '');
    workers[0]!.say({ type: 'failed', reason: 'tarmoq' });
    expect(await job).toBeNull();
    expect(python.getStatus()).toBe('failed');
    python.start();
    workers[1]!.say({ type: 'ready' });
    expect(python.getStatus()).toBe('ready');
  });
});
