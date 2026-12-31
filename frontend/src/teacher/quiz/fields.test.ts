import { describe, expect, it } from 'vitest';
import {
  convert, emptyFields, isUntouched, missingFields, problemsOf, reasonsOf, sameInput, serverProblems, timesOf, toggleCorrect, toInput, writeAnswer, type Fields,
} from './fields';

const filled = (over: Partial<Fields> = {}): Fields =>
  ({ ...emptyFields('CODE'), title: 'Bank', statement: 'Shart', sampleCheck: 'print(1)', sampleOutput: '1', ...over });
const test = (uid: string, check: string, output = '') => ({ uid, check, output });

describe('savol maydonlari', () => {
  it("server chegaralari bilan bir xil", () => {
    expect(problemsOf(filled())).toEqual({});
    expect(problemsOf(filled({ title: 'a'.repeat(80), statement: 'a'.repeat(2_000), solution: 'a'.repeat(10_000), sampleOutput: 'a'.repeat(4_000) }))).toEqual({});
    expect(Object.keys(problemsOf(filled({
      title: 'a'.repeat(81), statement: 'a'.repeat(2_001), starterCode: 'a'.repeat(10_001), sampleCheck: 'a'.repeat(10_001),
      sampleOutput: 'a'.repeat(4_001), solution: 'a'.repeat(10_001), hiddenTests: [test('x', 'a'.repeat(10_001), 'a'.repeat(4_001))],
    }))).sort()).toEqual(['sampleCheck', 'sampleOutput', 'solution', 'starterCode', 'statement', 'title', 'x.check', 'x.output']);
    expect(problemsOf(emptyFields('CODE'))).toEqual(Object.fromEntries(['title', 'statement', 'sampleCheck', 'sampleOutput'].map(name => [name, "To'ldirilishi shart."])));
  });

  it("bo'sh test yuborilmaydi, natijasi bor test esa kodsiz bo'lmaydi", () => {
    const fields = filled({ hiddenTests: [test('bosh', ' \n'), test('b', '', '5'), test('c', 'print(2)')] });
    expect(toInput(fields).hiddenTests).toEqual([{ check: '', output: '5' }, { check: 'print(2)', output: '' }]);
    expect(problemsOf(fields)).toEqual({ 'b.check': "To'ldirilishi shart." });
    expect(serverProblems({ 'hiddenTests[1].check': 'Xato', title: 'Nom' }, fields)).toEqual({ 'c.check': 'Xato', title: 'Nom' });
  });

  it("chetdagi bo'shliq nomda farq emas, kodda farq", () => {
    expect(sameInput(toInput(filled({ title: ' Bank ' })), toInput(filled()))).toBe(true);
    expect(sameInput(toInput(filled({ solution: 'x ' })), toInput(filled({ solution: 'x' })))).toBe(false);
  });

  it('qoralama', () => {
    expect(isUntouched(emptyFields('CODE'))).toBe(true);
    expect(isUntouched({ ...emptyFields('CODE'), timeLimitSeconds: 30, hiddenTests: [test('a', '')] })).toBe(true);
    expect(isUntouched({ ...emptyFields('CODE'), solution: 'x' })).toBe(false);
    expect(missingFields({ ...emptyFields('CODE'), title: 'Bank' })).toEqual(['shart', 'namuna test', 'kutilgan natija']);
  });
});

const answers = (...texts: string[]) => Array.from({ length: 4 }, (_, i) => ({ text: texts[i] ?? '', correct: i === 1 }));
const quiz = (over: Partial<Fields> = {}): Fields => ({ ...emptyFields('QUIZ'), statement: 'Qaysi biri?', answers: answers('a', 'b'), ...over });

describe('test savoli', () => {
  it("faqat o'z turiga tegishli maydonlar ketadi, oradagi bo'sh javob tashlanadi", () => {
    const input = toInput(quiz({ title: 'eski nom', solution: 'x', answers: [{ text: ' a ', correct: false }, { text: ' ', correct: false }, { text: 'c', correct: true }, { text: '', correct: false }] }));
    expect(input).toMatchObject({ type: 'QUIZ', title: '', solution: '', sampleCheck: '', timeLimitSeconds: 20 });
    expect(input.answers).toEqual([{ text: 'a', correct: false }, { text: 'c', correct: true }]);
    // Server nomni matndan yasaydi: bu tahrir hisoblanmaydi
    expect(sameInput({ ...input, title: 'Qaysi biri?' }, input)).toBe(true);
    expect(sameInput({ ...input, points: 'DOUBLE' }, input)).toBe(false);
  });

  it('nima yetishmasligi aniq aytiladi', () => {
    expect(reasonsOf(emptyFields('QUIZ'))).toEqual(['Savol yozilmagan', 'Kamida ikkita javob yozilishi kerak', "To'g'ri javob belgilanmagan"]);
    expect(reasonsOf({ ...emptyFields('TRUE_FALSE'), statement: 'Shundaymi?' })).toEqual(["To'g'ri javob belgilanmagan"]);
    expect(reasonsOf(quiz())).toEqual([]);
    expect(reasonsOf(quiz({ statement: 'a'.repeat(301), answers: answers('a', 'b'.repeat(121)) }))).toEqual([
      "Savol matni: ko'pi bilan 300 ta belgi bo'lsin, hozir 301 ta", "2-javob: ko'pi bilan 120 ta belgi bo'lsin, hozir 121 ta"]);
    expect(reasonsOf(emptyFields('CODE'))).toEqual(['Savol nomi yozilmagan', 'Shart yozilmagan', 'Namuna test yozilmagan', 'Kutilgan natija yozilmagan']);
    expect(Object.keys(problemsOf(quiz({ codeBlock: 'a'.repeat(2_001) })))).toEqual(['codeBlock']);
  });

  it("server xatosi muharrirdagi o'z javobiga tushadi", () => {
    expect(serverProblems({ 'answers[1].text': 'Xato' }, quiz({ answers: answers('a', '', 'c') }))).toEqual({ 'answers.2': 'Xato' });
  });

  it("belgilash: testda bir nechtasi, to'g'ri/noto'g'rida bittasi; matn o'chsa belgi ham o'chadi", () => {
    const right = (list: { correct: boolean }[]) => list.flatMap(({ correct }, i) => correct ? [i] : []);
    expect(right(toggleCorrect(quiz(), 0))).toEqual([0, 1]);
    expect(right(toggleCorrect(quiz(), 1))).toEqual([]);
    const truth = { ...emptyFields('TRUE_FALSE'), answers: toggleCorrect(emptyFields('TRUE_FALSE'), 0) };
    expect(right(truth.answers)).toEqual([0]);
    expect(right(toggleCorrect(truth, 1))).toEqual([1]);
    expect(right(writeAnswer(quiz(), 1, ' '))).toEqual([]);
  });

  it("turi almashganda saqlasa bo'ladigani saqlanadi, yo'qoladigani aytiladi", () => {
    const code = filled({ starterCode: 'x = 1', solution: 'y', hiddenTests: [test('a', 'print(1)')], points: 'DOUBLE' });
    const toQuiz = convert(code, 'QUIZ');
    expect(toQuiz.fields).toMatchObject({ type: 'QUIZ', statement: 'Shart', codeBlock: 'x = 1', points: 'DOUBLE', timeLimitSeconds: 20, solution: '' });
    expect(toQuiz.lost).toEqual(['savol nomi', 'namuna test', 'kutilgan natija', 'yashirin testlar', 'yechim']);
    const toCode = convert(quiz({ codeBlock: 'x = 1' }), 'CODE');
    expect(toCode).toMatchObject({ fields: { statement: 'Qaysi biri?', starterCode: 'x = 1', timeLimitSeconds: 120, answers: [] }, lost: ['javoblar'] });
    expect(convert(quiz(), 'TRUE_FALSE').lost).toEqual(['javoblar']);
    const truth = { ...emptyFields('TRUE_FALSE'), statement: 'Shundaymi?', timeLimitSeconds: 45, answers: toggleCorrect(emptyFields('TRUE_FALSE'), 1) };
    const there = convert(truth, 'QUIZ');
    expect(there).toMatchObject({ lost: [], fields: { timeLimitSeconds: 45 } });
    expect(there.fields.answers.map(({ text }) => text)).toEqual(["To'g'ri", "Noto'g'ri", '', '']);
    expect(convert(there.fields, 'TRUE_FALSE')).toEqual({ fields: truth, lost: [] });
    expect(convert(emptyFields('CODE'), 'QUIZ')).toEqual({ fields: emptyFields('QUIZ'), lost: [] });
  });

  it("vaqtlar ro'yxati turga qarab, saqlangan boshqacha qiymat ham yo'qolmaydi", () => {
    expect(timesOf(quiz())).toEqual([5, 10, 15, 20, 30, 45, 60, 90, 120, 180, 240]);
    expect(timesOf(filled({ timeLimitSeconds: 45 }))).toEqual([30, 45, 60, 120, 180, 300, 600]);
  });
});
