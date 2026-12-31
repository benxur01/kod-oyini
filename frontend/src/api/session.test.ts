import { beforeEach, describe, expect, it } from 'vitest';
import { safeStorage } from '../lib/storage';
import { ApiError, NetworkError, type Request, type RequestOptions } from './http';
import { Session } from './session';

const GRACE = 10_000;

/** Server va cookie: refresh token bir martalik. Eskisi 10 soniyadan keyin kelsa hamma sessiya bekor bo'ladi. */
class FakeServer {
  cookie = 'r0';
  valid = 'r0';
  private readonly used = new Map<string, number>();
  access = '';
  refreshes = 0;
  down = false;
  readonly calls: string[] = [];

  readonly request: Request = async <T>(_method: string, path: string, options: RequestOptions = {}) => {
    const sent = this.cookie;
    await Promise.resolve();
    if (this.down) throw new NetworkError();
    this.calls.push(path);
    if (path === '/api/auth/refresh') {
      const usedAt = this.used.get(sent);
      const graced = usedAt !== undefined && Date.now() - usedAt <= GRACE && this.valid !== 'bekor';
      if (sent !== this.valid && !graced) {
        this.valid = 'bekor';
        throw new ApiError(401, 'UNAUTHENTICATED', '');
      }
      if (!graced) this.used.set(sent, Date.now());
      this.refreshes++;
      this.valid = `r${this.refreshes}`;
      this.access = `a${this.refreshes}`;
      await Promise.resolve();
      this.cookie = this.valid;
      return { accessToken: this.access, expiresAt: '', teacher: { id: 't', email: 'e', name: 'Dilnoza' } } as T;
    }
    if (options.headers?.['Authorization'] !== `Bearer ${this.access}`) throw new ApiError(401, 'UNAUTHENTICATED', '');
    return 'ok' as T;
  };
}

/** Brauzerdagidek: bir nomdagi qulf hamma tablar uchun umumiy. */
const locks = () => {
  let last: Promise<unknown> = Promise.resolve();
  return { request: (_: string, work: () => Promise<unknown>) => (last = last.catch(() => undefined).then(work)) } as unknown as LockManager;
};

const store = safeStorage(() => localStorage);
let server: FakeServer;
let shared: LockManager;
const tab = () => new Session({ request: server.request, storage: store, locks: shared, now: Date.now });

beforeEach(() => {
  localStorage.clear();
  store.setItem('kod-oyini:kirgan', '1');
  server = new FakeServer();
  shared = locks();
});

describe('Session', () => {
  it("bir vaqtdagi so'rovlar bitta yangilashni kutadi", async () => {
    const session = tab();
    await expect(Promise.all([1, 2, 3].map(() => session.call('GET', '/api/quizzes')))).resolves.toEqual(['ok', 'ok', 'ok']);
    expect(server.refreshes).toBe(1);
  });

  it("menyu uchun taxmin so'rov yubormaydi, tiklash rad etilsa belgi o'chadi", async () => {
    const session = tab();
    expect(session.seemsSignedIn()).toBe(true);
    expect(server.calls).toEqual([]);
    server.cookie = 'eskirgan';
    await session.restore();
    expect(session.seemsSignedIn()).toBe(false);
    expect(tab().seemsSignedIn()).toBe(false);
  });

  it("401 kelsa bir marta yangilab, so'rovni bir marta qaytaradi", async () => {
    const session = tab();
    await session.refresh();
    server.access = 'eskirgan';
    await expect(Promise.all([session.call('GET', '/a'), session.call('GET', '/b')])).resolves.toEqual(['ok', 'ok']);
    expect(server.refreshes).toBe(2);
    expect(server.calls.filter(path => path === '/a')).toHaveLength(2);
  });

  it("ikki tab bir vaqtda yangilasa ham bir martalik token qayta yuborilmaydi", async () => {
    const [first, second] = [tab(), tab()];
    await Promise.all([first.restore(), second.restore()]);
    expect(first.getTeacher()).toMatchObject({ name: 'Dilnoza' });
    expect(second.getTeacher()).toMatchObject({ name: 'Dilnoza' });
    expect(server.valid).not.toBe('bekor');
  });

  it("cookie yaroqsiz bo'lsa chiqariladi, ikkinchi urinish bo'lmaydi", async () => {
    const session = tab();
    server.valid = 'boshqa';
    await expect(session.call('GET', '/api/quizzes')).rejects.toMatchObject({ code: 'UNAUTHENTICATED' });
    expect(session.getTeacher()).toBeNull();
    expect(server.calls).toEqual(['/api/auth/refresh']);
  });

  it("internet uzilgani chiqib ketish emas", async () => {
    const session = tab();
    server.down = true;
    await expect(session.restore()).rejects.toBeInstanceOf(NetworkError);
    expect(session.getTeacher()).toBeUndefined();
    server.down = false;
    await session.restore();
    expect(session.getTeacher()).toMatchObject({ name: 'Dilnoza' });
  });

  it("hali kirilmagan brauzerda behuda so'rov yo'q", async () => {
    localStorage.clear();
    const session = tab();
    await session.restore();
    expect(session.getTeacher()).toBeNull();
    expect(server.calls).toEqual([]);
  });

  it("yangilash o'rtasida sahifa qayta yuklansa ham kirish saqlanadi: eski cookie imkon ichida qayta ketadi", async () => {
    await tab().refresh();
    server.cookie = 'r0'; // yangi cookie yetib kelmay qoldi
    const reloaded = tab();
    await reloaded.restore();
    expect(reloaded.getTeacher()).toMatchObject({ name: 'Dilnoza' });
    await expect(reloaded.call('GET', '/api/quizzes')).resolves.toBe('ok');
  });
});
