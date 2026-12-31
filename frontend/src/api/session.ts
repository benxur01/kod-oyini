import { useSyncExternalStore } from 'react';
import type { AuthResponse, Teacher } from './types';
import { ApiError, hasCode, request as defaultRequest, type Request, type RequestOptions } from './http';
import { storage, type KeyValue } from '../lib/storage';

/**
 * O'qituvchi sessiyasi. Access token faqat xotirada, refresh token HttpOnly cookie da.
 *
 * Refresh token bir martalik: eskisi qayta yuborilsa server kirishning hammasini bekor qiladi. Shuning uchun
 * yangilash bir vaqtda bitta: tab ichida umumiy va'da, tablar orasida navigator.locks. Sahifa yangilash o'rtasida
 * qayta yuklansa, eski cookie qayta ketadi: buning uchun serverda 10 soniyalik imkon bor (docs/api.md).
 */

const LOCK = 'kod-oyini:refresh';
/** Bu brauzerda kirilgan. Belgi bo'lmasa cookie ham yo'q, behuda so'rov yuborilmaydi. */
const HINT = 'kod-oyini:kirgan';

type Locks = Pick<LockManager, 'request'>;

export interface SessionDeps {
  request: Request;
  storage: KeyValue;
  locks: Locks | undefined;
  now(): number;
}

/** undefined: hali noma'lum, null: kirilmagan. */
type State = Teacher | null | undefined;

export class Session {
  private token: string | null = null;
  private issuedAt = 0;
  private teacher: State = undefined;
  private refreshing: Promise<string> | null = null;
  private readonly listeners = new Set<() => void>();

  constructor(private readonly deps: SessionDeps) {}

  readonly subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  readonly getTeacher = (): State => this.teacher;

  /**
   * So'rov yubormasdan taxmin: menyuda "Kirish" yoki "Chiqish" turishini tanlash uchun, huquq bermaydi. Cookie eskirgan
   * bo'lsa ham zarari yo'q: o'qituvchi sahifasi bosilganda tiklash rad etiladi va kirish sahifasi ochiladi.
   */
  readonly seemsSignedIn = (): boolean => this.teacher === undefined ? this.deps.storage.getItem(HINT) !== null : this.teacher !== null;

  /** Sahifa ochilganda: cookie bo'lsa sessiyani tiklaydi. Tarmoq xatosi tashlanadi, holat noma'lumligicha qoladi. */
  async restore(): Promise<void> {
    if (this.teacher) return;
    if (!this.deps.storage.getItem(HINT)) return this.set(null);
    try {
      await this.refresh();
    } catch (error) {
      if (this.teacher !== null) throw error;
    }
  }

  async login(email: string, password: string): Promise<void> {
    this.accept(await this.deps.request<AuthResponse>('POST', '/api/auth/login', { body: { email, password } }));
  }

  async register(name: string, email: string, password: string): Promise<void> {
    this.accept(await this.deps.request<AuthResponse>('POST', '/api/auth/register', { body: { name, email, password } }));
  }

  async logout(): Promise<void> {
    await this.exclusive(() => this.deps.request('POST', '/api/auth/logout'));
    this.set(null);
  }

  /** Token bilan so'rov. 401 kelsa bir marta yangilaydi va bir marta qaytaradi. */
  async call<T>(method: string, path: string, options: RequestOptions = {}): Promise<T> {
    const used = this.token ?? await this.refresh();
    const send = (token: string) => this.deps.request<T>(method, path,
      { ...options, headers: { ...options.headers, Authorization: `Bearer ${token}` } });
    try {
      return await send(used);
    } catch (error) {
      if (!hasCode(error, 'UNAUTHENTICATED')) throw error;
    }
    // Shu orada boshqa so'rov yangilab bo'lgan bo'lishi mumkin.
    return send(this.token && this.token !== used ? this.token : await this.refresh());
  }

  /** WebSocket uchun: ulanish paytida kamida `maxAge` dan yosh token. */
  async freshToken(maxAge: number): Promise<string> {
    return this.token && this.deps.now() - this.issuedAt < maxAge ? this.token : this.refresh();
  }

  refresh(): Promise<string> {
    this.refreshing ??= this.exclusive(() => this.rotate()).finally(() => { this.refreshing = null; });
    return this.refreshing;
  }

  private async rotate(): Promise<string> {
    try {
      const response = await this.deps.request<AuthResponse>('POST', '/api/auth/refresh', { keepalive: true });
      this.accept(response);
      return response.accessToken;
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) this.set(null);
      throw error;
    }
  }

  /** navigator.locks faqat https va localhost da bor; boshqa joyda Secure cookie ham saqlanmaydi. */
  private exclusive<T>(work: () => Promise<T>): Promise<T> {
    return this.deps.locks ? this.deps.locks.request(LOCK, work) as Promise<T> : work();
  }

  private accept(response: AuthResponse): void {
    this.token = response.accessToken;
    this.issuedAt = this.deps.now();
    this.set(response.teacher);
  }

  private set(teacher: Teacher | null): void {
    if (teacher) this.deps.storage.setItem(HINT, '1');
    else {
      this.token = null;
      this.deps.storage.removeItem(HINT);
    }
    this.teacher = teacher;
    this.listeners.forEach(listener => listener());
  }
}

export const session = new Session({
  request: defaultRequest,
  storage,
  locks: navigator.locks,
  now: Date.now,
});

export const useTeacher = () => useSyncExternalStore(session.subscribe, session.getTeacher);
