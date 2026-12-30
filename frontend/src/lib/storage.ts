export interface KeyValue {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
  keys(): string[];
}

/** localStorage o'chirilgan yoki to'lgan bo'lsa ham o'yin to'xtamaydi: qiymat shu sahifa yopilguncha xotirada turadi. */
export function safeStorage(open: () => Storage): KeyValue {
  const memory = new Map<string, string>();
  const attempt = <T>(work: (store: Storage) => T, fallback: T): T => {
    try {
      return work(open());
    } catch {
      return fallback;
    }
  };
  return {
    getItem: key => memory.get(key) ?? attempt(store => store.getItem(key), null),
    setItem(key, value) {
      const saved = attempt(store => { store.setItem(key, value); return true; }, false);
      if (saved) memory.delete(key);
      else memory.set(key, value);
    },
    removeItem(key) {
      memory.delete(key);
      attempt(store => store.removeItem(key), undefined);
    },
    keys: () => [...new Set([...memory.keys(), ...attempt(store => Object.keys(store), [])])],
  };
}

export const storage = safeStorage(() => localStorage);

export function readJson<T>(store: KeyValue, key: string): T | null {
  try {
    return JSON.parse(store.getItem(key) ?? 'null') as T | null;
  } catch {
    return null;
  }
}
