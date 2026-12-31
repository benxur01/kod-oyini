import { beforeEach, expect, it } from 'vitest';
import { storage } from '../lib/storage';
import { draftedQuizzes, forgetQuiz } from './quiz/drafts';
import { DEFAULT_SETTINGS, rememberSettings, savedSettings } from './rooms';

beforeEach(() => localStorage.clear());

it("xona sozlamalari har o'qituvchiniki alohida, buzilgan yozuv odatdagisini beradi", () => {
  expect(savedSettings(storage, 'a')).toEqual(DEFAULT_SETTINGS);
  rememberSettings(storage, 'a', { ...DEFAULT_SETTINGS, autoplay: true, showText: false });
  expect(savedSettings(storage, 'a')).toEqual({ ...DEFAULT_SETTINGS, autoplay: true, showText: false });
  expect(savedSettings(storage, 'b')).toEqual(DEFAULT_SETTINGS);
  expect(savedSettings(storage, undefined)).toEqual(DEFAULT_SETTINGS);
  localStorage.setItem('kod-oyini:xona:a', '{"autoplay":"ha","giveNicknames":true,"eski":1}');
  expect(savedSettings(storage, 'a')).toEqual({ ...DEFAULT_SETTINGS, giveNicknames: true });
  localStorage.setItem('kod-oyini:xona:a', '{');
  expect(savedSettings(storage, 'a')).toEqual(DEFAULT_SETTINGS);
});

it("qoralamasi bor o'yinlar ro'yxati, o'chirilgan o'yinniki tozalanadi", () => {
  for (const key of ['q1:a', 'q1:b', 'q2:c']) localStorage.setItem(`kod-oyini:muharrir:${key}`, '{}');
  expect([...draftedQuizzes(storage)]).toEqual(['q1', 'q2']);
  forgetQuiz(storage, 'q1');
  expect([...draftedQuizzes(storage)]).toEqual(['q2']);
});
