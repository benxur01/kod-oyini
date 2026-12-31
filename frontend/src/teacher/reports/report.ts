import type { PlayerAnswer, PlayerRow, Report, TaskRow } from '../../api/types';
import { number } from '../../lib/format';
import { SHORT_TYPES } from '../../ui/Choice';

/** Ma'lumot yo'q: tartiblaganda eng oxirida */
export const NONE = -1;
/** Shundan past foiz: savol qiyin yoki o'quvchiga yordam kerak */
export const LOW = 35;

const percentOf = (correct: number, total: number): number | null => total ? Math.round(correct / total * 100) : null;

/** Tekshirib bo'lmagan javob hech kimning aybi emas, foizga kirmaydi. */
const graded = ({ correct, partial, wrong, skipped, missing }: TaskRow) => correct + partial + wrong + skipped + missing;

/** To'g'ri javoblar foizi, hisoblaydigan javob bo'lmasa null. Ballsiz savollar kirmaydi: ularda ko'pincha to'g'ri javobning o'zi yo'q. */
export function correctPercent(tasks: readonly TaskRow[]): number | null {
  const scored = tasks.filter(({ points }) => points !== 'NONE');
  return percentOf(scored.reduce((sum, row) => sum + row.correct, 0), scored.reduce((sum, row) => sum + graded(row), 0));
}

/** Bitta o'quvchiniki, xuddi shu qoida bilan. U kirguncha yopilgan savollar `answers` da yo'q. */
export function playerPercent({ answers }: PlayerRow, tasks: readonly TaskRow[]): number | null {
  const free = new Set(tasks.filter(({ points }) => points === 'NONE').map(({ index }) => index));
  const counted = answers.filter(({ index, status }) => !free.has(index) && status !== 'UNGRADED' && status !== 'PENDING');
  return percentOf(counted.filter(({ status }) => status === 'CORRECT').length, counted.length);
}

/** Eng kam to'g'ri yechilgan savol. Teng bo'lsa birinchisi, hammasi to'liq yechilgan bo'lsa yo'q. */
export function hardest(tasks: TaskRow[]): TaskRow | null {
  let found: TaskRow | null = null;
  let lowest = 100;
  for (const task of tasks) {
    const percent = correctPercent([task]);
    if (percent !== null && percent < lowest) {
      found = task;
      lowest = percent;
    }
  }
  return found;
}

export interface Low<T> {
  row: T;
  percent: number;
}

/** Foizi past qatorlar, eng pasti birinchi. */
function lowest<T>(rows: readonly T[], percent: (row: T) => number | null): Low<T>[] {
  return rows.flatMap(row => {
    const value = percent(row);
    return value !== null && value < LOW ? [{ row, percent: value }] : [];
  }).sort((a, b) => a.percent - b.percent);
}

export const hardTasks = (tasks: readonly TaskRow[]): Low<TaskRow>[] => lowest(tasks, task => correctPercent([task]));
export const needHelp = ({ players, tasks }: Report): Low<PlayerRow>[] => lowest(players, player => playerPercent(player, tasks));

const isSent = ({ status }: PlayerAnswer) => status !== 'MISSING';

/** Birorta savolga javob bergan, lekin oxirgisiga (yoki oxirgilariga) javob yubormagan o'quvchilar. */
export const unfinished = (players: readonly PlayerRow[]): PlayerRow[] =>
  players.filter(({ answers }) => answers.some(isSent) && !isSent(answers.at(-1)!));

/** Birorta javob yuborilmagan yoki savol natijasi chiqmagan: jadvalda ko'rsatadigan narsa yo'q. */
export const isEmpty = (report: Report): boolean =>
  report.tasks.every(({ correct, partial, wrong, skipped, ungraded }) => !(correct + partial + wrong + skipped + ungraded));

/** 48 -> "48 s", 84 -> "1 daq 24 s" */
export function durationText(seconds: number | null): string {
  if (seconds === null) return "yo'q";
  const minutes = Math.floor(seconds / 60);
  return minutes ? `${minutes} daq ${seconds % 60} s` : `${seconds} s`;
}

export interface Column<T> {
  name: string;
  /** Tartiblash uchun qiymat: matn alifbo bo'yicha, son kattadan */
  value(row: T): string | number;
  numeric: boolean;
  /** Katakdagi yozuv, berilmasa qiymatning o'zi */
  text?(row: T): string;
  /** Foiz: qiymat yonida chiziq bilan */
  bar?: boolean;
  /** Tor ekranda joy yetmaydi: ustun yashirinadi, qiymati ochilgan qatorda ham bor */
  extra?: boolean;
  /** Foiz bo'lmasa nima yoziladi */
  none?(row: T): string;
}

export interface Sort {
  column: number;
  descending: boolean;
}

/** Sarlavha bosilganda: son kattadan, matn A dan boshlanadi, yana bosilsa teskari. */
export const nextSort = <T>(columns: Column<T>[], current: Sort, column: number): Sort =>
  current.column === column ? { column, descending: !current.descending } : { column, descending: columns[column]?.numeric ?? false };

export function sorted<T>(rows: T[], columns: Column<T>[], { column, descending }: Sort): T[] {
  const value = columns[column]?.value;
  if (!value) return rows;
  const direction = descending ? -1 : 1;
  // Teng qatorlar serverdan kelgan tartibda qoladi.
  return [...rows].sort((a, b) => {
    const [x, y] = [value(a), value(b)];
    return direction * (typeof x === 'number' && typeof y === 'number' ? x - y : String(x).toLowerCase().localeCompare(String(y).toLowerCase()));
  });
}

export const playerColumns = (tasks: readonly TaskRow[]): Column<PlayerRow>[] => [
  { name: "O'rin", value: row => row.rank, numeric: true },
  { name: 'Taxallus', value: row => row.nickname, numeric: false },
  { name: "To'g'ri foizi", value: row => playerPercent(row, tasks) ?? NONE, numeric: true, bar: true },
  { name: 'Javobsiz', value: row => row.missing, numeric: true, extra: true },
  { name: 'Ball', value: row => row.score, numeric: true, text: row => number(row.score) },
];

export const taskColumns = (): Column<TaskRow>[] => [
  { name: 'Savol', value: row => row.index, numeric: true, text: row => `${row.index + 1}. ${row.text}` },
  { name: 'Turi', value: row => SHORT_TYPES[row.type], numeric: false, extra: true },
  { name: "To'g'ri foizi", value: row => correctPercent([row]) ?? NONE, numeric: true, bar: true, none: row => row.points === 'NONE' ? 'ballsiz' : "yo'q" },
  { name: "O'rtacha vaqt", value: row => row.averageSeconds ?? NONE, numeric: true, extra: true, text: row => durationText(row.averageSeconds) },
];

/** "To'g'ri 3, xato 2, javobsiz 1": faqat bor bo'lganlari. */
export const countsText = ({ correct, partial, wrong, skipped, missing, ungraded }: Pick<TaskRow, 'correct' | 'partial' | 'wrong' | 'skipped' | 'missing' | 'ungraded'>): string =>
  ([["to'g'ri", correct], ['qisman', partial], ['xato', wrong], ["o'tkazdi", skipped], ['javobsiz', missing], ['tekshirilmagan', ungraded]] as const)
    .filter(([, count]) => count > 0).map(([name, count]) => `${name} ${count}`).join(', ');
