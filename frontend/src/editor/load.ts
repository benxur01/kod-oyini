import { lazy } from 'react';
import PlainEditor from './PlainEditor';

/**
 * Muharrir alohida bo'lak. Yuklanmasa (internet uzilgan payt) oddiy matn maydoni ishlaydi. U alohida bo'lak emas:
 * o'sha paytda uni ham yuklab bo'lmasdi.
 */
export const loadEditor = () => import('./CodeEditor').catch(() => ({ default: PlainEditor }));
export const CodeEditor = lazy(loadEditor);
