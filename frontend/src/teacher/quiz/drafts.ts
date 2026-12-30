import { readJson, type KeyValue } from '../../lib/storage';
import type { Fields } from './fields';

/**
 * Serverga yetib bormagan tahrirlar shu brauzerda turadi: sahifa yopilsa, kompyuter o'chsa yoki internet uzilsa ham
 * yo'qolmaydi. Server qabul qilgach o'chiriladi.
 */
const PREFIX = 'kod-oyini:muharrir:';

export interface Draft {
  /** Savol id si, serverda hali yo'q bo'lsa mahalliy kalit */
  key: string;
  /** null: savol hali o'yinga qo'shilmagan */
  id: string | null;
  /** Tahrir shu versiyadan boshlangan */
  version: number;
  fields: Fields;
  at: string;
}

export interface Drafts {
  all(): Draft[];
  save(draft: Draft): void;
  forget(key: string): void;
}

const draftKeys = (store: KeyValue) => store.keys().filter(key => key.startsWith(PREFIX));

/** Shu brauzerda serverga yetmagan tahrir bormi. */
export const hasDrafts = (store: KeyValue): boolean => draftKeys(store).length > 0;

/** Hisobdan chiqilganda: qoralamada yechim va yashirin testlar bor, umumiy kompyuterda qolib ketmasin. */
export const clearDrafts = (store: KeyValue): void => draftKeys(store).forEach(key => store.removeItem(key));

export function draftsOf(store: KeyValue, quizId: string): Drafts {
  const prefix = `${PREFIX}${quizId}:`;
  return {
    all: () => store.keys().filter(key => key.startsWith(prefix)).map(key => readJson<Draft>(store, key))
      .filter(draft => draft !== null).sort((a, b) => a.at.localeCompare(b.at)),
    save: draft => store.setItem(prefix + draft.key, JSON.stringify(draft)),
    forget: key => store.removeItem(prefix + key),
  };
}
