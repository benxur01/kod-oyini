import { describe, expect, it } from 'vitest';
import type { PlayerAnswer, PlayerRow, Report, TaskRow } from '../../api/types';
import { fullDate, timeText } from '../../lib/format';
import {
  correctPercent, countsText, durationText, hardest, hardTasks, isEmpty, needHelp, nextSort, NONE, playerColumns, playerPercent, sorted, taskColumns, unfinished,
} from './report';

const none = { correct: 0, partial: 0, wrong: 0, skipped: 0, missing: 0, ungraded: 0 };
const task = (index: number, over: Partial<TaskRow>): TaskRow =>
  ({ ...none, index, title: `Savol ${index}`, text: `Savol ${index}`, averageSeconds: 30, type: 'CODE', answers: null, points: 'STANDARD', gameTaskId: `t${index}`, ...over });
const answers = (...statuses: (PlayerAnswer['status'] | null)[]): PlayerAnswer[] =>
  statuses.flatMap((status, index) => status ? [{ index, status, answer: null, points: 0 }] : []);
const player = (rank: number, nickname: string, score: number, over: Partial<PlayerRow> = {}): PlayerRow => ({ ...none, rank, nickname, score, answers: [], ...over });
const report = (tasks: TaskRow[], players: PlayerRow[] = []): Report => ({
  gameId: 'g', quizTitle: '', startedAt: null, finishedAt: null, players, tasks, durationSeconds: null, quizId: null,
  settings: { showText: true, shuffleTasks: false, shuffleAnswers: false, autoplay: false, giveNicknames: false },
});

describe('hisobot', () => {
  it("to'g'ri foizi: javobsizlar kiradi, tekshirib bo'lmaganlari kirmaydi", () => {
    expect(correctPercent([task(0, { correct: 2, wrong: 1, missing: 1, ungraded: 9 })])).toBe(50);
    expect(correctPercent([task(0, { correct: 1, partial: 1, skipped: 1 }), task(1, { correct: 3 })])).toBe(67);
    expect(correctPercent([task(0, { ungraded: 3 })])).toBeNull();
    expect(correctPercent([])).toBeNull();
  });

  it('ballsiz savol foizga ham, qiyinlar qatoriga ham kirmaydi', () => {
    const tasks = [task(0, { correct: 1, wrong: 1 }), task(1, { wrong: 9, points: 'NONE' })];
    expect(correctPercent(tasks)).toBe(50);
    expect(correctPercent([tasks[1]!])).toBeNull();
    expect(hardest(tasks)?.index).toBe(0);
    expect(hardTasks(tasks)).toEqual([]);
    expect(playerPercent(player(1, 'Ali', 0, { answers: answers('CORRECT', 'WRONG') }), tasks)).toBe(100);
  });

  it("o'quvchi foizi: kirguncha yopilgan savollar va tekshirilmagan javob kirmaydi", () => {
    const tasks = [0, 1, 2, 3].map(index => task(index, {}));
    expect(playerPercent(player(1, 'Ali', 0, { answers: answers('CORRECT', 'PARTIAL', 'MISSING', 'UNGRADED') }), tasks)).toBe(33);
    expect(playerPercent(player(1, 'Ali', 0, { answers: answers(null, null, null, 'CORRECT') }), tasks)).toBe(100);
    expect(playerPercent(player(1, 'Ali', 0), tasks)).toBeNull();
  });

  it("qiyin savollar va yordam kerak bo'lganlar: 35% dan kam, eng pasti birinchi", () => {
    const tasks = [task(0, { correct: 34, wrong: 66 }), task(1, { correct: 35, wrong: 65 }), task(2, { wrong: 4 })];
    expect(hardTasks(tasks).map(({ row, percent }) => [row.index, percent])).toEqual([[2, 0], [0, 34]]);
    const value = report(tasks, [player(1, 'Ali', 9, { answers: answers('CORRECT', 'WRONG', 'WRONG') }), player(2, 'Vali', 5, { answers: answers('CORRECT', 'CORRECT', 'WRONG') }),
      player(3, 'Soli', 0, { answers: answers('MISSING', 'WRONG', 'SKIPPED') })]);
    expect(needHelp(value).map(({ row, percent }) => [row.nickname, percent])).toEqual([['Soli', 0], ['Ali', 33]]);
  });

  it("oxirigacha bormaganlar: boshida javob bergan, oxirgisiga bermagan", () => {
    const rows = [player(1, 'Oxirigacha', 0, { answers: answers('MISSING', 'WRONG', 'SKIPPED') }), player(2, 'Ketgan', 0, { answers: answers('CORRECT', 'MISSING', 'MISSING') }),
      player(3, 'Jim', 0, { answers: answers('MISSING', 'MISSING', 'MISSING') }), player(4, 'Kechikkan', 0, { answers: answers(null, null, 'CORRECT') }), player(5, "Yo'q", 0)];
    expect(unfinished(rows).map(({ nickname }) => nickname)).toEqual(['Ketgan']);
  });

  it('eng qiyin savol', () => {
    const tasks = [task(0, { correct: 3 }), task(1, { correct: 1, wrong: 2 }), task(2, { correct: 1, partial: 2 }), task(3, { ungraded: 3 })];
    expect(hardest(tasks)?.index).toBe(1);
    expect(hardest([task(0, { correct: 3 })])).toBeNull();
    expect(hardest([])).toBeNull();
  });

  it("bo'sh hisobot: hech kim javob yubormagan", () => {
    expect(isEmpty(report([]))).toBe(true);
    expect(isEmpty(report([task(0, { missing: 5 })]))).toBe(true);
    expect(isEmpty(report([task(0, { missing: 5 }), task(1, { skipped: 1 })]))).toBe(false);
  });

  it('yozuvlar', () => {
    expect([null, 0, 48, 84, 120].map(durationText)).toEqual(["yo'q", '0 s', '48 s', '1 daq 24 s', '2 daq 0 s']);
    const [index, type, percent, time] = taskColumns();
    expect(index!.text!(task(2, { text: '<b>Bank</b>' }))).toBe('3. <b>Bank</b>');
    expect(type!.value(task(0, { type: 'TRUE_FALSE' }))).toBe("To'g'ri/noto'g'ri");
    expect(percent!.value(task(0, {}))).toBe(NONE);
    expect([percent!.none!(task(0, {})), percent!.none!(task(0, { points: 'NONE' }))]).toEqual(["yo'q", 'ballsiz']);
    expect(time!.text!(task(0, { averageSeconds: null }))).toBe("yo'q");
    expect(playerColumns([]).at(-1)!.text!(player(1, 'Madina', 9310))).toBe('9\u00a0310');
    expect(countsText(task(0, { correct: 3, wrong: 2, ungraded: 1 }))).toBe("to'g'ri 3, xato 2, tekshirilmagan 1");
  });

  it("tartiblash: son kattadan, ism A dan, yana bosilsa teskari", () => {
    const rows = [player(1, 'madina', 900), player(2, 'Ali', 500, { missing: 3 }), player(3, 'Bek', 500, { missing: 1 })];
    const columns = playerColumns([]);
    const first = { column: 0, descending: false };
    const names = (sort: typeof first) => sorted(rows, columns, sort).map(row => row.nickname);
    const byName = nextSort(columns, first, 1);
    expect(names(byName)).toEqual(['Ali', 'Bek', 'madina']);
    expect(names(nextSort(columns, byName, 1))).toEqual(['madina', 'Bek', 'Ali']);
    expect(names(nextSort(columns, first, 3))).toEqual(['Ali', 'Bek', 'madina']);
    expect(names(nextSort(columns, first, 4))).toEqual(['madina', 'Ali', 'Bek']);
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
