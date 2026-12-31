import type { GameStatus, SubmissionInput } from '../api/types';
import { isTransient } from '../api/http';
import type { KeyValue } from '../lib/storage';
import { loadAnswer, saveAnswer, type Answer } from './storage';

/** Boshlang'ich kod o'zgarmagan yoki hammasi o'chirilgan bo'lsa, yuboradigan narsa yo'q. */
export const isWritten = (code: string, starter: string): boolean => code.trim() !== '' && code.trim() !== starter.trim();

export interface AutoSendInput {
  status: GameStatus;
  endsAt: number | null;
  now: number;
  answered: boolean;
  code: string;
  starter: string;
}

/** Vaqt tugaganda yoki o'qituvchi savolni yopganda yozilgan kod o'zi ketadi: server yana 2 soniya qabul qiladi. */
export function shouldAutoSend({ status, endsAt, now, answered, code, starter }: AutoSendInput): boolean {
  if (answered || !isWritten(code, starter)) return false;
  return status === 'GRADING' || (status === 'QUESTION' && endsAt !== null && now >= endsAt);
}

const RETRY = 1_000;

function bodyOf({ taskId, code, choice }: Answer): SubmissionInput {
  if (choice !== undefined) return { gameTaskId: taskId, answer: choice };
  return code === null ? { gameTaskId: taskId, skip: true } : { gameTaskId: taskId, code };
}

interface Deps {
  gameId: string;
  store: KeyValue;
  post(body: SubmissionInput): Promise<void>;
  /** Yetkazildi yoki rad etildi */
  onSettled(answer: Answer): void;
}

/**
 * Joriy savolga bitta javob. Avval saqlanadi, keyin yuboriladi: internet uzilsa yoki sahifa yopilsa ham yo'qolmaydi.
 * Javob yo'lda qolib, takror yuborilsa server birinchisini oladi, ball ikki marta sanalmaydi.
 */
export class AnswerBox {
  private answer: Answer | null;
  private sending = false;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private readonly listeners = new Set<() => void>();

  constructor(private readonly deps: Deps) {
    this.answer = loadAnswer(deps.store, deps.gameId);
  }

  readonly subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  readonly getAnswer = (): Answer | null => this.answer;

  /** Bu savolga javob berilgan bo'lsa e'tiborga olinmaydi. */
  submit(question: { taskId: string; index: number }, code: string | null, auto: boolean): void {
    this.add({ ...question, gameId: this.deps.gameId, code, auto, status: 'pending' });
  }

  /** Test savoli: bitta bosish. Ikkinchisi (boshqa javob bo'lsa ham) e'tiborga olinmaydi. */
  choose(question: { taskId: string; index: number }, choice: number): void {
    this.add({ ...question, gameId: this.deps.gameId, code: null, choice, auto: false, status: 'pending' });
  }

  private add(answer: Answer): void {
    if (this.answer?.taskId === answer.taskId) return;
    this.set(answer);
    void this.flush();
  }

  /** Boshqa savol ochildi: eskisiga endi javob berib bo'lmaydi. */
  forgetOthers(taskId: string): void {
    if (this.answer && this.answer.taskId !== taskId && this.answer.status === 'pending') {
      this.set({ ...this.answer, status: 'rejected' });
    }
  }

  async flush(): Promise<void> {
    clearTimeout(this.timer);
    const answer = this.answer;
    if (this.sending || answer?.status !== 'pending') return;
    this.sending = true;
    let status: Answer['status'] = 'delivered';
    try {
      await this.deps.post(bodyOf(answer));
    } catch (error) {
      status = isTransient(error) ? 'pending' : 'rejected';
    }
    this.sending = false;
    if (this.answer !== answer) return void this.flush(); // shu orada keyingi savol ochildi
    if (status === 'pending') {
      this.timer = setTimeout(() => void this.flush(), RETRY);
      return;
    }
    const settled = { ...answer, status };
    this.set(settled);
    this.deps.onSettled(settled);
  }

  stop(): void {
    clearTimeout(this.timer);
  }

  private set(answer: Answer): void {
    this.answer = answer;
    saveAnswer(this.deps.store, answer);
    this.listeners.forEach(listener => listener());
  }
}
