import { describe, expect, it } from 'vitest';
import { emptyFields, isUntouched, missingFields, problemsOf, sameInput, serverProblems, toInput, type Fields } from './fields';

const filled = (over: Partial<Fields> = {}): Fields =>
  ({ ...emptyFields(), title: 'Bank', statement: 'Shart', sampleCheck: 'print(1)', sampleOutput: '1', ...over });
const test = (uid: string, check: string, output = '') => ({ uid, check, output });

describe('savol maydonlari', () => {
  it("server chegaralari bilan bir xil", () => {
    expect(problemsOf(filled())).toEqual({});
    expect(problemsOf(filled({ title: 'a'.repeat(80), statement: 'a'.repeat(2_000), solution: 'a'.repeat(10_000), sampleOutput: 'a'.repeat(4_000) }))).toEqual({});
    expect(Object.keys(problemsOf(filled({
      title: 'a'.repeat(81), statement: 'a'.repeat(2_001), starterCode: 'a'.repeat(10_001), sampleCheck: 'a'.repeat(10_001),
      sampleOutput: 'a'.repeat(4_001), solution: 'a'.repeat(10_001), hiddenTests: [test('x', 'a'.repeat(10_001), 'a'.repeat(4_001))],
    }))).sort()).toEqual(['sampleCheck', 'sampleOutput', 'solution', 'starterCode', 'statement', 'title', 'x.check', 'x.output']);
    expect(problemsOf(emptyFields())).toEqual(Object.fromEntries(['title', 'statement', 'sampleCheck', 'sampleOutput'].map(name => [name, "To'ldirilishi shart."])));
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
    expect(isUntouched(emptyFields())).toBe(true);
    expect(isUntouched({ ...emptyFields(), timeLimitSeconds: 30, hiddenTests: [test('a', '')] })).toBe(true);
    expect(isUntouched({ ...emptyFields(), solution: 'x' })).toBe(false);
    expect(missingFields({ ...emptyFields(), title: 'Bank' })).toEqual(['shart', 'namuna test', 'kutilgan natija']);
  });
});
