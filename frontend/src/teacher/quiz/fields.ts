import type { Task, TaskInput } from '../../api/types';

/** Muharrirdagi savol maydonlari, serverga ketadigan shakli va chegaralari (docs/api.md). Sof funksiyalar. */

export interface HiddenTest {
  /** Faqat brauzerda: test o'chirilsa ham qolganlarining muharriri almashib ketmaydi. */
  uid: string;
  check: string;
  output: string;
}

export type Fields = Omit<TaskInput, 'hiddenTests'> & { hiddenTests: HiddenTest[] };

export const MAX_TESTS = 20;
export const MAX_TASKS = 50;
const MAX_TITLE = 80;
const MAX_STATEMENT = 2_000;
const MAX_CODE = 10_000;
const MAX_OUTPUT = 4_000;

export const newTest = (): HiddenTest => ({ uid: crypto.randomUUID(), check: '', output: '' });

export const emptyFields = (): Fields => ({
  title: '', statement: '', starterCode: '', sampleCheck: '', sampleOutput: '', hiddenTests: [], solution: '', timeLimitSeconds: 120,
});

export const fromTask = ({ title, statement, starterCode, sampleCheck, sampleOutput, hiddenTests, solution, timeLimitSeconds }: Task): Fields => ({
  title, statement, starterCode, sampleCheck, sampleOutput, solution, timeLimitSeconds,
  hiddenTests: hiddenTests.map(({ check, output }) => ({ uid: crypto.randomUUID(), check, output })),
});

const blank = (text: string) => !text.trim();

/** Hali hech narsa yozilmagan test yuborilmaydi va savolni saqlashga xalaqit bermaydi. */
export const writtenTests = (fields: Fields): HiddenTest[] => fields.hiddenTests.filter(test => !blank(test.check) || !blank(test.output));

/** Server nom va shart chetidagi bo'shliqlarni olib tashlaydi, shuning uchun ular farq hisoblanmaydi. */
export const toInput = (fields: Fields): TaskInput => ({
  ...fields, title: fields.title.trim(), statement: fields.statement.trim(),
  hiddenTests: writtenTests(fields).map(({ check, output }) => ({ check, output })),
});

export function sameInput(a: TaskInput, b: TaskInput): boolean {
  const key = (input: TaskInput) => JSON.stringify([input.title, input.statement, input.starterCode, input.sampleCheck,
    input.sampleOutput, input.solution, input.timeLimitSeconds, input.hiddenTests.map(({ check, output }) => [check, output])]);
  return key(a) === key(b);
}

/** Yangi savolga hali hech narsa yozilmagan. */
export const isUntouched = (fields: Fields): boolean => sameInput(toInput(fields), { ...toInput(emptyFields()), timeLimitSeconds: fields.timeLimitSeconds });

const REQUIRED = { title: 'savol nomi', statement: 'shart', sampleCheck: 'namuna test', sampleOutput: 'kutilgan natija' } as const;

/** Savol o'yinga qo'shilishi uchun yetishmayotgan maydonlar. */
export const missingFields = (fields: Fields): string[] =>
  (Object.keys(REQUIRED) as (keyof typeof REQUIRED)[]).filter(name => blank(fields[name])).map(name => REQUIRED[name]);

export type Problems = Record<string, string>;

export const testField = (uid: string, name: 'check' | 'output') => `${uid}.${name}`;

/** Server rad etadigan maydonlar va sababi. Matn kesilmaydi: ortig'ini o'qituvchi o'zi qisqartiradi. */
export function problemsOf(fields: Fields): Problems {
  const found: Problems = {};
  const limit = (key: string, text: string, max: number) => {
    if (text.length > max) found[key] = `Ko'pi bilan ${max} ta belgi bo'lsin, hozir ${text.length} ta.`;
  };
  const required = (key: string, text: string) => {
    if (blank(text)) found[key] = "To'ldirilishi shart.";
  };
  limit('title', fields.title.trim(), MAX_TITLE);
  limit('statement', fields.statement.trim(), MAX_STATEMENT);
  for (const name of ['starterCode', 'sampleCheck', 'solution'] as const) limit(name, fields[name], MAX_CODE);
  limit('sampleOutput', fields.sampleOutput, MAX_OUTPUT);
  for (const name of Object.keys(REQUIRED) as (keyof typeof REQUIRED)[]) required(name, fields[name]);
  for (const { uid, check, output } of writtenTests(fields)) {
    limit(testField(uid, 'check'), check, MAX_CODE);
    required(testField(uid, 'check'), check);
    limit(testField(uid, 'output'), output, MAX_OUTPUT);
  }
  return found;
}

/** Server xatosidagi `hiddenTests[1].check` ni shu testning o'ziga bog'laydi. */
export function serverProblems(errors: Problems, fields: Fields): Problems {
  const tests = writtenTests(fields);
  return Object.fromEntries(Object.entries(errors).map(([field, message]) => {
    const [, index, name] = /^hiddenTests\[(\d+)\]\.(check|output)$/.exec(field) ?? [];
    const test = tests[Number(index)];
    return [test ? testField(test.uid, name as 'check' | 'output') : field, message];
  }));
}
