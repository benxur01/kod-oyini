import type { CSSProperties, ReactNode } from 'react';
import type { PointsMode, TaskType } from '../api/types';
import { clockText } from '../lib/format';
import { Sticker } from './display';
import { Icon } from './Icon';

/** Test savoli hamma joyda bir xil ko'rinadi: proyektor, telefon, muharrir va ko'rib chiqish. */

export const LETTERS = ['A', 'B', 'C', 'D'] as const;

export const TYPE_NAMES: Record<TaskType, string> = { CODE: 'Kod yozish', QUIZ: 'Test', TRUE_FALSE: "To'g'ri yoki noto'g'ri" };

/** Ro'yxat va kichik belgilarda: to'liq nomi sig'maydi. */
export const SHORT_TYPES: Record<TaskType, string> = { ...TYPE_NAMES, CODE: 'Kod', TRUE_FALSE: "To'g'ri/noto'g'ri" };

/** "A: list", matni telefonga yuborilmagan bo'lsa "A" */
export const answerLabel = (index: number, text: string): string => text ? `${LETTERS[index]}: ${text}` : LETTERS[index]!;

export function PointsSticker({ mode, className = '' }: { mode: PointsMode; className?: string }) {
  if (mode === 'STANDARD') return null;
  return <Sticker color={mode === 'DOUBLE' ? 'coral' : undefined} className={className}>{mode === 'DOUBLE' ? '2 baravar ball' : 'Ballsiz savol'}</Sticker>;
}

/** Matn uzunligiga qarab shrift darajasi: 1 eng katta. Chegaralar qatorga sig'ish uchun ko'z bilan tanlangan. */
export function textLevel(text: string, limits: readonly [number, number, number]): number {
  const level = limits.findIndex(limit => text.length <= limit);
  return level < 0 ? 4 : level + 1;
}

export const longest = (texts: readonly string[]): string => texts.reduce((a, b) => a.length >= b.length ? a : b, '');

export type AnswerState = 'open' | 'right' | 'wrong';

/** Javobning ichi: harf, matn va natija belgisi. Rang faqat bezak, javobni harf va belgi ajratadi. */
export function AnswerFace({ index, text, state = 'open', children }: { index: number; text: string; state?: AnswerState; children?: ReactNode }) {
  return (
    <>
      <span className="answer__letter" aria-hidden="true">{LETTERS[index]}</span>
      {text && <span className="answer__text">{text}</span>}
      {state !== 'open' && (
        <span className="answer__mark"><Icon name={state === 'right' ? 'check' : 'x'} /><span className="sr">{state === 'right' ? "to'g'ri javob" : 'xato javob'}</span></span>
      )}
      {children}
    </>
  );
}

export const answerClass = (index: number, state: AnswerState = 'open') => `answer answer--${LETTERS[index]!.toLowerCase()} ${state === 'open' ? '' : `is-${state}`}`;

/** Proyektordagi javoblar: 2x2. `right` natija ochilganda beriladi. */
export function AnswerBoard({ answers, right }: { answers: readonly string[]; right?: readonly boolean[] }) {
  const state = (i: number): AnswerState => !right ? 'open' : right[i] ? 'right' : 'wrong';
  return (
    <ol className={`answers answers--${textLevel(longest(answers), [24, 48, 84])}`} aria-label="Javoblar">
      {answers.map((text, i) => <li key={i} className={answerClass(i, state(i))}><AnswerFace index={i} text={text} state={state(i)} /></li>)}
    </ol>
  );
}

const LAST = 5_000;

/** Qolgan soniyalar doirada. Oxirgi 5 soniyada chekkasi yo'g'on va sariq bo'ladi. */
export function TimeDial({ left, total }: { left: number; total: number }) {
  const text = left >= 60_000 ? clockText(left) : String(Math.ceil(left / 1000));
  const part = Math.min(1, Math.max(0, left / total));
  return (
    <div className={`dial ${left <= LAST ? 'dial--last' : left >= 60_000 ? 'dial--daqiqa' : ''}`} role="timer" aria-label={`Qolgan vaqt ${clockText(left)}`} style={{ '--qism': `${(part * 360).toFixed(0)}deg` } as CSSProperties}>
      <b className="dial__num">{text}</b><span className="dial__name">{left >= 60_000 ? 'daqiqa' : 'soniya'}</span>
    </div>
  );
}
