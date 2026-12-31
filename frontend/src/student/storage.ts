import type { JoinResponse } from '../api/types';
import { readJson, type KeyValue } from '../lib/storage';

const PLAYER = 'kod-oyini:oquvchi';
const CODE = 'kod-oyini:kod:';
const ANSWER = 'kod-oyini:javob';

export interface Player extends JoinResponse {
  pin: string;
}

export const loadPlayer = (store: KeyValue) => readJson<Player>(store, PLAYER);

/** Yangi o'yinga kirildi: oldingi o'yindan qolgan hamma narsa almashadi. */
export function savePlayer(store: KeyValue, player: Player): void {
  clearGame(store);
  store.setItem(PLAYER, JSON.stringify(player));
}

export function clearPlayer(store: KeyValue): void {
  clearGame(store);
  store.removeItem(PLAYER);
}

/** O'yin tugadi: kodlar va javob belgisi kerak emas, o'quvchi esa yakuniy o'rnini ko'rib turaveradi. */
export function clearGame(store: KeyValue): void {
  store.keys().filter(key => key.startsWith(CODE) || key === ANSWER).forEach(key => store.removeItem(key));
}

const codeKey = (gameId: string, taskId: string) => `${CODE}${gameId}:${taskId}`;

export const loadCode = (store: KeyValue, gameId: string, taskId: string) => store.getItem(codeKey(gameId, taskId));

export const saveCode = (store: KeyValue, gameId: string, taskId: string, code: string) =>
  store.setItem(codeKey(gameId, taskId), code);

/** Shu savolga berilgan javob. Yetkazilguncha saqlanadi, sahifa yopilib ochilsa ham yuborish davom etadi. */
export interface Answer {
  gameId: string;
  taskId: string;
  /** Savol tartibi: SCOREBOARD da savolning o'zi kelmaydi. */
  index: number;
  /** null: test savoli yoki savol o'tkazib yuborildi */
  code: string | null;
  /** Test savolida bosilgan javob raqami */
  choice?: number;
  /** Vaqt tugab, o'zi yuborilgan */
  auto: boolean;
  status: 'pending' | 'delivered' | 'rejected';
}

export const isSkipped = (answer: Answer | null): boolean => answer?.code === null && answer.choice === undefined;

export function loadAnswer(store: KeyValue, gameId: string): Answer | null {
  const answer = readJson<Answer>(store, ANSWER);
  return answer?.gameId === gameId ? answer : null;
}

export const saveAnswer = (store: KeyValue, answer: Answer) => store.setItem(ANSWER, JSON.stringify(answer));
