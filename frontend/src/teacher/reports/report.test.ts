import { describe, expect, it } from 'vitest';
import type { PlayerRow, Report, TaskRow } from '../../api/types';
import { fullDate, timeText } from '../../lib/format';
import { correctPercent, durationText, hardest, isEmpty, nextSort, NONE, playerColumns, sorted, taskColumns } from './report';

const none = { correct: 0, partial: 0, wrong: 0, skipped: 0, missing: 0, ungraded: 0 };
const task = (index: number, over: Partial<TaskRow>): TaskRow => ({ ...none, index, title: `Savol ${index}`, averageSeconds: 30, ...over });
const player = (rank: number, nickname: string, score: number, over: Partial<PlayerRow> = {}): PlayerRow => ({ ...none, rank, nickname, score, ...over });

describe('hisobot', () => {
  it("to'g'ri foizi: javobsizlar kiradi, tekshirib bo'lmaganlari kirmaydi", () => {
    expect(correctPercent([task(0, { correct: 2, wrong: 1, missing: 1, ungraded: 9 })])).toBe(50);
    expect(correctPercent([task(0, { correct: 1, partial: 1, skipped: 1 }), task(1, { correct: 3 })])).toBe(67);
    expect(correctPercent([task(0, { ungraded: 3 })])).toBeNull();
    expect(correctPercent([])).toBeNull();
  });

  it('eng qiyin savol', () => {
    const tasks = [task(0, { correct: 3 }), task(1, { correct: 1, wrong: 2 }), task(2, { correct: 1, partial: 2 }), task(3, { ungraded: 3 })];
    expect(hardest(tasks)?.index).toBe(1);
    expect(hardest([task(0, { correct: 3 })])).toBeNull();
    expect(hardest([])).toBeNull();
  });

  it("bo'sh hisobot: hech kim javob yubormagan", () => {
    const report = (tasks: TaskRow[]): Report => ({ gameId: 'g', quizTitle: '', startedAt: null, finishedAt: null, players: [], tasks });
    expect(isEmpty(report([]))).toBe(true);
    expect(isEmpty(report([task(0, { missing: 5 })]))).toBe(true);
    expect(isEmpty(report([task(0, { missing: 5 }), task(1, { skipped: 1 })]))).toBe(false);
  });

  it('yozuvlar', () => {
    expect([null, 0, 48, 84, 120].map(durationText)).toEqual(["yo'q", '0 s', '48 s', '1 daq 24 s', '2 daq 0 s']);
    const [index, percent, ...rest] = taskColumns([task(0, {})]);
    expect(index!.text!(task(2, { title: '<b>Bank</b>' }))).toBe('3. <b>Bank</b>');
    expect(percent!.value(task(0, {}))).toBe(NONE);
    expect(rest.at(-1)!.text!(task(0, { averageSeconds: null }))).toBe("yo'q");
    expect(playerColumns([])[2]!.text!(player(1, 'Madina', 9310))).toBe('9\u00a0310');
  });

  it("\"Tekshirilmagan\" ustuni faqat kerak bo'lganda", () => {
    const names = (rows: PlayerRow[]) => playerColumns(rows).map(column => column.name);
    expect(names([player(1, 'Ali', 5)])).toEqual(["O'rin", 'Taxallus', 'Ball', "To'g'ri", 'Qisman', 'Xato', "O'tkazdi", 'Javobsiz']);
    expect(names([player(1, 'Ali', 5, { ungraded: 1 })]).at(-1)).toBe('Tekshirilmagan');
  });

  it("tartiblash: son kattadan, ism A dan, yana bosilsa teskari", () => {
    const rows = [player(1, 'madina', 900), player(2, 'Ali', 500, { correct: 3 }), player(3, 'Bek', 500, { correct: 1 })];
    const columns = playerColumns(rows);
    const first = { column: 0, descending: false };
    const names = (sort: typeof first) => sorted(rows, columns, sort).map(row => row.nickname);
    const byName = nextSort(columns, first, 1);
    expect(names(byName)).toEqual(['Ali', 'Bek', 'madina']);
    expect(names(nextSort(columns, byName, 1))).toEqual(['madina', 'Bek', 'Ali']);
    expect(names(nextSort(columns, first, 3))).toEqual(['Ali', 'Bek', 'madina']);
    expect(names(nextSort(columns, first, 2))).toEqual(['madina', 'Ali', 'Bek']);
    expect(rows.map(row => row.rank)).toEqual([1, 2, 3]);
  });
});

it('sana va vaqt', () => {
  const now = new Date(2026, 11, 29, 18, 0);
  expect(timeText(new Date(2026, 11, 29, 9, 5).toISOString(), now)).toBe('09:05');
  expect(timeText(new Date(2026, 11, 22, 14, 32).toISOString(), now)).toBe('22-dekabr, 14:32');
  expect(timeText(new Date(2025, 0, 2, 14, 32).toISOString(), now)).toBe('2-yanvar 2025, 14:32');
  expect(fullDate(new Date(2026, 11, 29).toISOString())).toBe('29-dekabr 2026');
});
