import type { PointsMode, Task, TaskInput, TaskType } from '../../api/types';

/** Muharrirdagi savol maydonlari, serverga ketadigan shakli va chegaralari (docs/api.md). Sof funksiyalar. */

export interface HiddenTest {
  /** Faqat brauzerda: test o'chirilsa ham qolganlarining muharriri almashib ketmaydi. */
  uid: string;
  check: string;
  output: string;
}

export interface Answer {
  text: string;
  correct: boolean;
}

/** Hamma turning maydonlari birga. Test savolida `answers` doim 4 ta joy (bo'shlari ham), to'g'ri/noto'g'rida 2 ta, kodda yo'q. */
export type Fields = Omit<TaskInput, 'hiddenTests' | 'answers'> & { hiddenTests: HiddenTest[]; answers: Answer[] };

export const MAX_TESTS = 20;
export const MAX_TASKS = 50;
export const MAX_QUESTION = 300;
export const MAX_ANSWER = 120;
const MAX_TITLE = 80;
const MAX_STATEMENT = 2_000;
const MAX_CODE = 10_000;
const MAX_SHOWN_CODE = 2_000;
const MAX_OUTPUT = 4_000;
const SLOTS = 4;

export const isChoice = (type: TaskType): boolean => type !== 'CODE';

const TIMES: Record<'code' | 'choice', readonly number[]> = {
  code: [30, 60, 120, 180, 300, 600],
  choice: [5, 10, 15, 20, 30, 45, 60, 90, 120, 180, 240],
};
/** Shu turda tanlanadigan vaqtlar. Boshqacha qiymat saqlangan bo'lsa, u ham ro'yxatda turadi. */
export const timesOf = ({ type, timeLimitSeconds }: Fields): number[] =>
  [...new Set([...TIMES[isChoice(type) ? 'choice' : 'code'], timeLimitSeconds])].sort((a, b) => a - b);

/** 90 -> "1 daqiqa 30 soniya" */
export const timeName = (seconds: number): string => {
  const minutes = Math.floor(seconds / 60);
  return [minutes && `${minutes} daqiqa`, seconds % 60 && `${seconds % 60} soniya`].filter(Boolean).join(' ');
};

export const newTest = (): HiddenTest => ({ uid: crypto.randomUUID(), check: '', output: '' });

const TRUE_FALSE = ["To'g'ri", "Noto'g'ri"] as const;
const trueFalse = (correct: number | null): Answer[] => TRUE_FALSE.map((text, i) => ({ text, correct: i === correct }));
const padded = (answers: readonly Answer[]): Answer[] =>
  Array.from({ length: SLOTS }, (_, i) => ({ text: answers[i]?.text ?? '', correct: answers[i]?.correct ?? false }));

const emptyAnswers = (type: TaskType): Answer[] => type === 'QUIZ' ? padded([]) : type === 'TRUE_FALSE' ? trueFalse(null) : [];

export const emptyFields = (type: TaskType): Fields => ({
  type, points: 'STANDARD', title: '', statement: '', codeBlock: '', answers: emptyAnswers(type), starterCode: '', sampleCheck: '',
  sampleOutput: '', hiddenTests: [], solution: '', timeLimitSeconds: isChoice(type) ? 20 : 120,
});

export const fromTask = ({ type, points, title, statement, codeBlock, answers, starterCode, sampleCheck, sampleOutput, hiddenTests, solution, timeLimitSeconds }: Task): Fields => ({
  type, points, title, statement, codeBlock, starterCode, sampleCheck, sampleOutput, solution, timeLimitSeconds,
  answers: type === 'QUIZ' ? padded(answers) : answers.map(({ text, correct }) => ({ text, correct })),
  hiddenTests: hiddenTests.map(({ check, output }) => ({ uid: crypto.randomUUID(), check, output })),
});

const blank = (text: string) => !text.trim();

/** Hali hech narsa yozilmagan test yuborilmaydi va savolni saqlashga xalaqit bermaydi. */
export const writtenTests = (fields: Fields): HiddenTest[] => fields.hiddenTests.filter(test => !blank(test.check) || !blank(test.output));

/** Matni bor javoblar va muharrirdagi joyi. Oradagi bo'sh joylar tashlab ketiladi. */
export const writtenAnswers = ({ answers }: Pick<Fields, 'answers'>): (Answer & { slot: number })[] =>
  answers.map((answer, slot) => ({ ...answer, slot })).filter(({ text }) => !blank(text));

/** Turiga tegishli bo'lmagan maydonlar bo'sh ketadi. Test savolining nomini server matnidan o'zi yasaydi. */
export function toInput(fields: Fields): TaskInput {
  const { type, points, timeLimitSeconds } = fields;
  const statement = fields.statement.trim();
  if (isChoice(type)) {
    return {
      type, points, timeLimitSeconds, statement, title: '', codeBlock: blank(fields.codeBlock) ? '' : fields.codeBlock,
      answers: writtenAnswers(fields).map(({ text, correct }) => ({ text: text.trim(), correct })),
      starterCode: '', sampleCheck: '', sampleOutput: '', solution: '', hiddenTests: [],
    };
  }
  const { starterCode, sampleCheck, sampleOutput, solution } = fields;
  return {
    type, points, timeLimitSeconds, statement, title: fields.title.trim(), codeBlock: '', answers: [], starterCode, sampleCheck, sampleOutput, solution,
    hiddenTests: writtenTests(fields).map(({ check, output }) => ({ check, output })),
  };
}

export function sameInput(a: TaskInput, b: TaskInput): boolean {
  const key = (input: TaskInput) => JSON.stringify([input.type, input.points, isChoice(input.type) ? '' : input.title, input.statement, input.codeBlock,
    input.answers.map(({ text, correct }) => [text, correct]), input.starterCode, input.sampleCheck, input.sampleOutput, input.solution,
    input.timeLimitSeconds, input.hiddenTests.map(({ check, output }) => [check, output])]);
  return key(a) === key(b);
}

/** Yangi savolga hali hech narsa yozilmagan. Vaqt va ball tanlangani yozuv hisoblanmaydi. */
export const isUntouched = (fields: Fields): boolean =>
  sameInput(toInput(fields), { ...toInput(emptyFields(fields.type)), timeLimitSeconds: fields.timeLimitSeconds, points: fields.points });

const CODE_REQUIRED = { title: 'savol nomi', statement: 'shart', sampleCheck: 'namuna test', sampleOutput: 'kutilgan natija' } as const;
type Required = keyof typeof CODE_REQUIRED;

/** Savol o'yinga qo'shilishi uchun yetishmayotgan narsalar. */
export function missingFields(fields: Fields): string[] {
  if (!isChoice(fields.type)) return (Object.keys(CODE_REQUIRED) as Required[]).filter(name => blank(fields[name])).map(name => CODE_REQUIRED[name]);
  const answers = writtenAnswers(fields);
  return [
    ...blank(fields.statement) ? ['savol matni'] : [],
    ...answers.length < 2 ? ['kamida ikkita javob'] : [],
    ...answers.some(({ correct }) => correct) ? [] : ["to'g'ri javob belgisi"],
  ];
}

export type Problems = Record<string, string>;

export const testField = (uid: string, name: 'check' | 'output') => `${uid}.${name}`;
export const answerField = (slot: number) => `answers.${slot}`;

const REQUIRED_TEXT = "To'ldirilishi shart.";

/** Server rad etadigan maydonlar va sababi. Matn kesilmaydi: ortig'ini o'qituvchi o'zi qisqartiradi. */
export function problemsOf(fields: Fields): Problems {
  const found: Problems = {};
  const limit = (key: string, text: string, max: number) => {
    if (text.length > max) found[key] = `Ko'pi bilan ${max} ta belgi bo'lsin, hozir ${text.length} ta.`;
  };
  const required = (key: string, text: string) => {
    if (blank(text)) found[key] = REQUIRED_TEXT;
  };
  if (isChoice(fields.type)) {
    const answers = writtenAnswers(fields);
    limit('statement', fields.statement.trim(), MAX_QUESTION);
    required('statement', fields.statement);
    limit('codeBlock', fields.codeBlock, MAX_SHOWN_CODE);
    if (answers.length < 2) found['answers'] = 'Kamida ikkita javob yozing.';
    else if (!answers.some(({ correct }) => correct)) found['answers'] = "To'g'ri javobni belgilang.";
    for (const { slot, text } of answers) limit(answerField(slot), text.trim(), MAX_ANSWER);
    return found;
  }
  limit('title', fields.title.trim(), MAX_TITLE);
  limit('statement', fields.statement.trim(), MAX_STATEMENT);
  for (const name of ['starterCode', 'sampleCheck', 'solution'] as const) limit(name, fields[name], MAX_CODE);
  limit('sampleOutput', fields.sampleOutput, MAX_OUTPUT);
  for (const name of Object.keys(CODE_REQUIRED) as Required[]) required(name, fields[name]);
  for (const { uid, check, output } of writtenTests(fields)) {
    limit(testField(uid, 'check'), check, MAX_CODE);
    required(testField(uid, 'check'), check);
    limit(testField(uid, 'output'), output, MAX_OUTPUT);
  }
  return found;
}

/** Yangi savolda bo'sh maydon hali xato emas: nima yetishmayotgani tepada yozilgan. */
export const isMissing = (field: string, fields: Fields): boolean =>
  field === 'answers' || (field in CODE_REQUIRED && blank(fields[field as Required]));

const FIELD_NAMES: Record<string, string> = {
  title: 'Savol nomi', statement: 'Savol matni', codeBlock: 'Savoldagi kod', starterCode: "Boshlang'ich kod", sampleCheck: 'Namuna test',
  sampleOutput: 'Kutilgan natija', solution: 'Yechim',
};
const SENTENCES: Record<string, string> = {
  'savol matni': 'Savol yozilmagan', 'kamida ikkita javob': 'Kamida ikkita javob yozilishi kerak', "to'g'ri javob belgisi": "To'g'ri javob belgilanmagan",
  'savol nomi': 'Savol nomi yozilmagan', shart: 'Shart yozilmagan', 'namuna test': 'Namuna test yozilmagan', 'kutilgan natija': 'Kutilgan natija yozilmagan',
};

/** "Saqlash" oynasi uchun: savolni o'ynab bo'lmasligining har bir sababi, to'liq gap bilan. */
export function reasonsOf(fields: Fields, refused: Problems = {}): string[] {
  const long = Object.entries({ ...problemsOf(fields), ...refused }).filter(([field]) => !isMissing(field, fields)).map(([field, message]) => {
    const [, slot] = /^answers\.(\d)$/.exec(field) ?? [];
    const name = slot ? `${Number(slot) + 1}-javob` : FIELD_NAMES[field] ?? 'Yashirin test';
    return `${name}: ${message.charAt(0).toLowerCase()}${message.slice(1).replace(/\.$/, '')}`;
  });
  return [...missingFields(fields).map(name => SENTENCES[name] ?? name), ...long];
}

/** Server xatosidagi `hiddenTests[1].check` va `answers[1].text` ni shu test yoki javobning o'ziga bog'laydi. */
export function serverProblems(errors: Problems, fields: Fields): Problems {
  const tests = writtenTests(fields);
  const answers = writtenAnswers(fields);
  return Object.fromEntries(Object.entries(errors).map(([field, message]) => {
    const [, index, name] = /^hiddenTests\[(\d+)\]\.(check|output)$/.exec(field) ?? [];
    const test = tests[Number(index)];
    if (test) return [testField(test.uid, name as 'check' | 'output'), message];
    const answer = answers[Number(/^answers\[(\d+)\]/.exec(field)?.[1])];
    return [answer ? answerField(answer.slot) : field, message];
  }));
}

/** To'g'ri belgisini almashtiradi: to'g'ri/noto'g'rida faqat bittasi, testda bir nechtasi mumkin. */
export const toggleCorrect = ({ type, answers }: Fields, slot: number): Answer[] =>
  answers.map((answer, i) => ({ ...answer, correct: i === slot ? type === 'TRUE_FALSE' || !answer.correct : type !== 'TRUE_FALSE' && answer.correct }));

/** Javob matni o'chirilsa, to'g'ri belgisi ham qolmaydi: bo'sh joy keyin boshqa javob bo'ladi. */
export const writeAnswer = ({ answers }: Fields, slot: number, text: string): Answer[] =>
  answers.map((answer, i) => i === slot ? { text, correct: answer.correct && !blank(text) } : answer);

/** Savol turini almashtiradi. @return yangi maydonlar va yo'qoladigan yozuvlar nomi (bo'sh bo'lsa so'rash shart emas) */
export function convert(from: Fields, type: TaskType): { fields: Fields; lost: string[] } {
  if (from.type === type) return { fields: from, lost: [] };
  const empty = { ...emptyFields(type), points: from.points };
  if (isChoice(from.type) && isChoice(type)) {
    const kept = { ...empty, statement: from.statement, codeBlock: from.codeBlock, timeLimitSeconds: from.timeLimitSeconds };
    if (type === 'QUIZ') return { fields: { ...kept, answers: padded(from.answers) }, lost: [] };
    const written = writtenAnswers(from);
    const same = written.length === 2 && written.every(({ text }, i) => text.trim() === TRUE_FALSE[i]);
    const right = written.findIndex(({ correct }) => correct);
    return { fields: { ...kept, answers: trueFalse(same && right >= 0 ? right : null) }, lost: written.length && !same ? ['javoblar'] : [] };
  }
  if (type === 'CODE') {
    const answered = from.type === 'QUIZ' ? writtenAnswers(from).length > 0 : from.answers.some(({ correct }) => correct);
    return { fields: { ...empty, statement: from.statement, starterCode: from.codeBlock }, lost: answered ? ['javoblar'] : [] };
  }
  const lost = [
    !blank(from.title) && !blank(from.statement) && 'savol nomi', !blank(from.sampleCheck) && 'namuna test', !blank(from.sampleOutput) && 'kutilgan natija',
    writtenTests(from).length > 0 && 'yashirin testlar', !blank(from.solution) && 'yechim',
  ].filter(name => name !== false);
  return { fields: { ...empty, statement: blank(from.statement) ? from.title : from.statement, codeBlock: from.starterCode }, lost };
}

export const POINTS: readonly { mode: PointsMode; name: string; text: string }[] = [
  { mode: 'STANDARD', name: 'Odatdagi', text: "To'g'ri javobga 500 dan 1000 gacha, tez bergan ko'proq oladi." },
  { mode: 'DOUBLE', name: '2 baravar', text: '1000 dan 2000 gacha. Seriya bonusi odatdagidek.' },
  { mode: 'NONE', name: 'Ballsiz', text: "Fikr so'rash uchun: ball ham, seriya ham o'zgarmaydi." },
];
