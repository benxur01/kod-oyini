import { readJson, type KeyValue } from '../../lib/storage';
import { emptyFields, type Fields } from './fields';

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
  /** Qo'shilmagan savolning ro'yxatdagi o'rni */
  place?: number;
  /** Shu id lar oldindan bor edi: ulardan birining matni bir xil bo'lsa ham, bu savol qo'shilgan degani emas (nusxa) */
  known?: string[];
}

export interface Drafts {
  all(): Draft[];
  save(draft: Draft): void;
  forget(key: string): void;
  /** Yangi o'yin serverda yaratildi: qoralamalar endi shu o'yinniki */
  moveTo(quizId: string): void;
}

const draftKeys = (store: KeyValue) => store.keys().filter(key => key.startsWith(PREFIX));

/** Shu brauzerda serverga yetmagan tahrir bormi. */
export const hasDrafts = (store: KeyValue): boolean => draftKeys(store).length > 0;

/** Shu o'yinlarda tugallanmagan savol bor. */
export const draftedQuizzes = (store: KeyValue): Set<string> =>
  new Set(draftKeys(store).map(key => key.slice(PREFIX.length).split(':')[0]!));

/** O'yin o'chirildi: uning qoralamalari ham kerak emas. */
export const forgetQuiz = (store: KeyValue, quizId: string): void =>
  draftKeys(store).filter(key => key.startsWith(`${PREFIX}${quizId}:`)).forEach(key => store.removeItem(key));

/** Hisobdan chiqilganda: qoralamada yechim va yashirin testlar bor, umumiy kompyuterda qolib ketmasin. */
export const clearDrafts = (store: KeyValue): void => draftKeys(store).forEach(key => store.removeItem(key));

/** Savol turlari qo'shilishidan oldin saqlangan qoralamada yangi maydonlar yo'q: u kod savoli. */
const upgraded = (draft: Draft): Draft => ({ ...draft, fields: { ...emptyFields('CODE'), ...draft.fields } });

export function draftsOf(store: KeyValue, quizId: string): Drafts {
  let prefix = `${PREFIX}${quizId}:`;
  const keys = () => store.keys().filter(key => key.startsWith(prefix));
  return {
    all: () => keys().map(key => readJson<Draft>(store, key))
      .filter(draft => draft !== null).map(upgraded).sort((a, b) => a.at.localeCompare(b.at)),
    save: draft => store.setItem(prefix + draft.key, JSON.stringify(draft)),
    forget: key => store.removeItem(prefix + key),
    moveTo(id) {
      const next = `${PREFIX}${id}:`;
      for (const key of keys()) {
        const value = store.getItem(key);
        if (value !== null) store.setItem(next + key.slice(prefix.length), value);
        store.removeItem(key);
      }
      prefix = next;
    },
  };
}
