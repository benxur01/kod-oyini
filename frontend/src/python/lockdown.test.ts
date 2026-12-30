import { describe, expect, it, vi } from 'vitest';
import { lockDown, remove, type Scope } from './lockdown';

const FILES = 'https://oyin.example/pyodide/1.0/';

/** Brauzerdagidek: bir qism narsa obyektning o'zida, bir qismi prototipida, biri o'chmaydigan. */
function fakeScope() {
  const network = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>(() => Promise.resolve(new Response('ok')));
  const parent = { fetch: network, indexedDB: {}, caches: {}, importScripts: () => undefined };
  const own = {
    XMLHttpRequest: {}, WebSocket: {}, BroadcastChannel: {}, Worker: {}, EventSource: {},
    navigator: Object.create({ locks: {}, storage: {}, userAgent: 'x' }) as object, location: { href: 'https://oyin.example/python/worker.js' },
    performance: {},
  };
  const scope = Object.assign(Object.create(parent) as object, own) as unknown as Scope & Record<string, unknown>;
  Object.defineProperty(scope, 'WebTransport', { value: {}, configurable: false, writable: true });
  return { scope, network, parent };
}

describe('lockDown', () => {
  it("tarmoq va xotira Python yuklanishidan oldin yopiladi, prototiplarda ham qolmaydi", () => {
    const { scope, parent } = fakeScope();
    lockDown(scope, FILES);
    const names = ['XMLHttpRequest', 'WebSocket', 'WebTransport', 'BroadcastChannel', 'Worker', 'EventSource', 'indexedDB', 'caches'];
    expect(names.filter(name => scope[name] !== undefined || Reflect.get(parent, name) !== undefined)).toEqual([]);
    const { navigator } = scope as unknown as { navigator: Record<string, unknown> };
    expect([navigator.locks, navigator.storage, navigator.userAgent]).toEqual([undefined, undefined, 'x']);
    expect((Reflect.getPrototypeOf(navigator) as Record<string, unknown>).locks).toBeUndefined();
    expect(scope['performance']).toBeDefined();
  });

  it("yuklash paytida faqat Python fayllari olinadi, keyin hech narsa", async () => {
    const { scope, network, parent } = fakeScope();
    const finish = lockDown(scope, FILES);
    const kept = scope.fetch;
    await expect(kept(`${FILES}python_stdlib.zip`)).resolves.toBeInstanceOf(Response);
    await expect(kept('/api/auth/refresh', { method: 'POST' })).rejects.toThrow('Tarmoq yopiq');
    await expect(kept(`${FILES}../../api/auth/refresh`)).rejects.toThrow('Tarmoq yopiq');
    // Usul va tana o'tkazilmaydi
    await kept(`${FILES}a.json`, { method: 'POST', body: 'x', credentials: 'include' });
    expect(network.mock.calls.at(-1)).toEqual([`${FILES}a.json`, {}]);

    finish();
    expect([scope.fetch, scope['importScripts'], Reflect.get(parent, 'fetch')]).toEqual([undefined, undefined, undefined]);
    await expect(kept(`${FILES}a.json`)).rejects.toThrow('Tarmoq yopiq');
    expect(network).toHaveBeenCalledTimes(2);
  });

  it("o'chirilgan nomni qayta yozib bo'lmaydi", () => {
    const target: Record<string, unknown> = { a: 1 };
    remove(target, 'a');
    expect(() => { target['a'] = 2; }).toThrow(TypeError);
    expect(target['a']).toBeUndefined();
  });
});
