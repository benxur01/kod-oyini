import { lazy } from 'react';

/** Muharrir alohida bo'lak. Yuklanmasa (internet uzilgan payt) oddiy matn maydoni ishlaydi. */
export const loadEditor = () => import('./CodeEditor').catch(() => import('./PlainEditor'));
export const CodeEditor = lazy(loadEditor);
