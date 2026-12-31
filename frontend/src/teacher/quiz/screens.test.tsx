import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AnswerView } from '../../student/AnswerScreen';
import { AnswerBars } from '../Reveal';
import { ChoiceForm } from './ChoiceForm';
import { IncompleteDialog } from './dialogs';
import { emptyFields, type Fields } from './fields';
import type { Question } from './store';

afterEach(cleanup);

describe('ChoiceForm', () => {
  const show = (type: 'QUIZ' | 'TRUE_FALSE') => {
    const latest: { fields: Fields } = { fields: emptyFields(type) };
    function Host() {
      const [fields, setFields] = useState(latest.fields);
      latest.fields = fields;
      return <ChoiceForm fields={fields} problems={{}} onEdit={change => setFields({ ...fields, ...change })} />;
    }
    render(<Host />);
    return latest;
  };

  it("belgi faqat javob yozilgach chiqadi, bir nechtasi to'g'ri bo'lishi mumkin", async () => {
    const user = userEvent.setup();
    const latest = show('QUIZ');
    expect(screen.queryByRole('checkbox')).toBeNull();
    await user.type(screen.getByLabelText('A javobi'), 'list{Enter}tuple');
    await user.click(screen.getByLabelText("A javobi to'g'ri"));
    await user.click(screen.getByLabelText("B javobi to'g'ri"));
    expect(latest.fields.answers.slice(0, 3)).toEqual([{ text: 'list', correct: true }, { text: 'tuple', correct: true }, { text: '', correct: false }]);
    await user.clear(screen.getByLabelText('A javobi'));
    expect(screen.getAllByRole('checkbox')).toHaveLength(1);
    expect(latest.fields.answers[0]).toEqual({ text: '', correct: false });
  });

  it("to'g'ri yoki noto'g'ri: matnlar o'zgarmaydi, bittasi tanlanadi", async () => {
    const user = userEvent.setup();
    const latest = show('TRUE_FALSE');
    expect(screen.getAllByRole('textbox')).toHaveLength(1);
    await user.click(screen.getByLabelText("A javobi to'g'ri"));
    await user.click(screen.getByLabelText("B javobi to'g'ri"));
    expect(latest.fields.answers.map(({ correct }) => correct)).toEqual([false, true]);
  });
});

it("Tuzatish o'sha savolni beradi, sabablar ro'yxatda", async () => {
  const user = userEvent.setup();
  const onFix = vi.fn<(question: Question) => void>();
  const question = { key: 'k', fields: { ...emptyFields('QUIZ'), statement: 'Chala?' } } as Question;
  render(<IncompleteDialog issues={[{ question, index: 3, reasons: ["To'g'ri javob belgilanmagan"] }]} total={5} onFix={onFix} onLeave={vi.fn<() => void>()} onClose={vi.fn<() => void>()} />);
  expect(screen.getByRole('dialog').textContent).toContain('hozircha 4 tasi tayyor');
  expect(screen.getByText("To'g'ri javob belgilanmagan")).toBeTruthy();
  await user.click(screen.getByRole('button', { name: '4-savolni tuzatish' }));
  expect(onFix).toHaveBeenCalledWith(question);
});

it("telefon: javob matni ko'rinadi, bosilgandan keyin boshqalari yopiladi", () => {
  const task = { type: 'QUIZ', points: 'STANDARD', statement: 'Qaysi?', codeBlock: '', answers: ['<b>list</b>', 'tuple'], timeLimitSeconds: 20 } as const;
  const view = (chosen: number | null) => <AnswerView index={0} total={2} nickname="Sevara" score={10} task={{ ...task, answers: [...task.answers] }} left={9_000} chosen={chosen} onAnswer={vi.fn<(i: number) => void>()} />;
  const { rerender } = render(view(null));
  expect(screen.getByRole('button', { name: '<b>list</b>' })).toBeTruthy();
  rerender(view(1));
  expect(screen.getByRole('button', { name: 'tuple' }).getAttribute('aria-pressed')).toBe('true');
  expect(screen.getByRole<HTMLButtonElement>('button', { name: '<b>list</b>' }).disabled).toBe(true);
});

it("natija ustunlari: son, harf va to'g'riligi rangsiz ham aytiladi", () => {
  render(<AnswerBars stats={[{ text: 'list', correct: true, count: 4 }, { text: 'tuple', correct: false, count: 0 }]} />);
  expect(screen.getAllByRole('listitem').map(item => item.getAttribute('aria-label'))).toEqual(["A, list: 4 ta, to'g'ri javob", 'B, tuple: 0 ta']);
});

it("matni yuborilmagan savolda telefonda faqat harflar, qaysi savol ekani proyektordan qaraladi", () => {
  const task = { type: 'QUIZ', points: 'STANDARD', statement: '', codeBlock: '', answers: ['', '', ''], timeLimitSeconds: 20, textHidden: true } as const;
  const { container } = render(<AnswerView index={0} total={2} nickname="Sevara" score={10} task={{ ...task, answers: [...task.answers] }} left={9_000} chosen={null} onAnswer={vi.fn<(i: number) => void>()} />);
  expect(screen.getAllByRole('button').map(button => button.getAttribute('aria-label'))).toEqual(['A javobi', 'B javobi', 'C javobi']);
  expect(screen.getByRole('heading', { name: 'Savol proyektorda' })).toBeTruthy();
  expect(container.querySelector('.answer__text')).toBeNull();
});
