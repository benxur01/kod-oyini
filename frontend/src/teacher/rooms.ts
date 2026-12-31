import { useMutation } from '@tanstack/react-query';
import { useNavigate } from 'react-router';
import { session } from '../api/session';
import type { GameSettings } from '../api/types';
import { readJson, storage, type KeyValue } from '../lib/storage';
import { teacherApi } from './api';

/** Xona sozlamalari: o'qituvchining oxirgi tanlovi shu brauzerda turadi va keyingi xonaga qo'yiladi. */

export const DEFAULT_SETTINGS: GameSettings = { showText: true, shuffleTasks: false, shuffleAnswers: false, autoplay: false, giveNicknames: false };

const keyOf = (teacherId: string) => `kod-oyini:xona:${teacherId}`;

/** Buzilgan yoki eski yozuvdan faqat tanish maydonlar olinadi. */
export function savedSettings(store: KeyValue, teacherId: string | undefined): GameSettings {
  const saved = teacherId === undefined ? null : readJson<Partial<Record<keyof GameSettings, unknown>>>(store, keyOf(teacherId));
  const names = Object.keys(DEFAULT_SETTINGS) as (keyof GameSettings)[];
  return Object.fromEntries(names.map(name => {
    const value = saved?.[name];
    return [name, typeof value === 'boolean' ? value : DEFAULT_SETTINGS[name]];
  })) as GameSettings;
}

export function rememberSettings(store: KeyValue, teacherId: string | undefined, settings: GameSettings): void {
  if (teacherId !== undefined) store.setItem(keyOf(teacherId), JSON.stringify(settings));
}

const teacherId = () => session.getTeacher()?.id;

/** Shu xonaniki almashadi va keyingi xonalar uchun ham eslab qolinadi. */
export async function changeSettings(gameId: string, settings: GameSettings): Promise<void> {
  await teacherApi.settings(gameId, settings);
  rememberSettings(storage, teacherId(), settings);
}

/** Yangi xona ochadi va unga o'tadi. Sozlama berilmasa, oxirgi marta tanlangani. */
export function useOpenRoom(beforeLeaving?: () => void) {
  const navigate = useNavigate();
  return useMutation({
    mutationFn: ({ quizId, settings }: { quizId: string; settings?: GameSettings }) =>
      teacherApi.createGame(quizId, settings ?? savedSettings(storage, teacherId())),
    onSuccess: game => {
      beforeLeaving?.();
      return navigate(`/oqituvchi/oyin/${game.id}`);
    },
  });
}
