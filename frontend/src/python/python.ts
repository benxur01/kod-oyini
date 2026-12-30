import { useSyncExternalStore } from 'react';
import type { RunRequest, RunResult, WorkerMessage } from './protocol';

export type PythonStatus = 'idle' | 'loading' | 'ready' | 'failed';

/** Shu vaqtda javob bermagan worker o'chiriladi: Python ichidagi cheklov ushlay olmagan sikl. */
const KILL_AFTER = 5_000;
export const TOO_LONG = "Kod juda uzoq ishladi. Cheksiz sikl yo'qmi?";

interface Job {
  request: RunRequest;
  done(result: RunResult | null): void;
}

type WorkerLike = Pick<Worker, 'postMessage' | 'terminate' | 'onmessage' | 'onerror'>;

/** Brauzerdagi Python. Kodlar navbat bilan bittalab ishlaydi. */
export class Python {
  private status: PythonStatus = 'idle';
  private worker: WorkerLike | null = null;
  private current: Job | null = null;
  private queue: Job[] = [];
  private killer: ReturnType<typeof setTimeout> | undefined;
  private readonly listeners = new Set<() => void>();

  constructor(private readonly create: () => WorkerLike) {}

  readonly subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  readonly getStatus = (): PythonStatus => this.status;

  /** Yuklashni boshlaydi. Yuklanayotgan yoki tayyor bo'lsa hech narsa qilmaydi. */
  start(): void {
    if (this.status === 'loading' || this.status === 'ready') return;
    this.set('loading');
    const worker = this.create();
    this.worker = worker;
    worker.onmessage = (event: MessageEvent<WorkerMessage>) => {
      const message = event.data;
      if (message.type === 'ready') {
        this.set('ready');
        this.next();
      } else if (message.type === 'failed') {
        this.fail();
      } else {
        this.finish(message.result);
      }
    };
    worker.onerror = () => this.fail();
  }

  /** null: Python yuklanmadi. */
  run(code: string, check: string): Promise<RunResult | null> {
    const source = `${code.trimEnd()}\n`;
    return new Promise(done => {
      this.queue.push({ request: { source, full: source + check }, done });
      this.start();
      this.next();
    });
  }

  private next(): void {
    if (this.current || this.status !== 'ready') return;
    this.current = this.queue.shift() ?? null;
    if (!this.current) return;
    this.worker?.postMessage(this.current.request);
    this.killer = setTimeout(() => {
      this.worker?.terminate();
      this.set('idle');
      this.start();
      this.finish({ output: '', error: TOO_LONG, line: 0 });
    }, KILL_AFTER);
  }

  private finish(result: RunResult | null): void {
    clearTimeout(this.killer);
    const job = this.current;
    this.current = null;
    job?.done(result);
    this.next();
  }

  private fail(): void {
    this.worker?.terminate();
    this.worker = null;
    this.set('failed');
    const waiting = this.queue;
    this.queue = [];
    this.finish(null);
    waiting.forEach(job => job.done(null));
  }

  private set(status: PythonStatus): void {
    this.status = status;
    this.listeners.forEach(listener => listener());
  }
}

/** Sahifada bitta: kutish ekranida yuklana boshlaydi, savollar almashganda saqlanib qoladi. */
export const python = new Python(() => new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' }));

export const usePythonStatus = () => useSyncExternalStore(python.subscribe, python.getStatus);
