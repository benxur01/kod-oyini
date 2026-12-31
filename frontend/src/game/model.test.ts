import { describe, expect, it } from 'vitest';
import type { PublicTask, RoundResult, StateResponse } from '../api/types';
import type { Incoming } from './events';
import { initialModel, reduce, type Action, type Model } from './model';

const T0 = '2026-12-29T18:00:00Z';
const T1 = '2026-12-29T18:02:00Z';
const task: PublicTask = {
  id: 't1', type: 'CODE', points: 'STANDARD', title: 'Bank hisobi', statement: 'Shart', starterCode: 'pass', sampleCheck: 'print(1)', sampleOutput: '1', timeLimitSeconds: 120,
};
const round: RoundResult = {
  status: 'CORRECT', passed: 1, total: 1, basePoints: 900, streakBonus: 100, points: 1000, streak: 2, score: 1900, rank: 1, rankChange: 1,
  nextNickname: null, pointsToNext: null, pointsMode: 'STANDARD', answer: null, correctAnswers: null,
};

const response = (over: Partial<StateResponse> = {}): StateResponse => ({
  gameId: 'g', quizTitle: 'Klass', pin: '482913', status: 'LOBBY', index: -1, total: 2, locked: false, serverTime: T0,
  startsAt: null, endsAt: null, task: null, seq: 5, hasCode: true, me: null, host: null, ...over,
});
const student = (over: Partial<StateResponse> = {}) =>
  response({ me: { playerId: 'p', nickname: 'Sevara', score: 0, streak: 0, submitted: false, result: null }, ...over });
const player = { id: 'p', nickname: 'Sevara', ready: false, connected: true };
const teacher = (over: Partial<StateResponse> = {}) =>
  response({
    host: {
      players: [{ ...player, score: 700 }], submitted: 0, gradedCount: 0, reveal: null, scoreboard: null, joinCode: 'kod', joinAddress: null,
      judgeWorking: true, settings: { showText: true, shuffleTasks: false, shuffleAnswers: false, autoplay: false, giveNicknames: false }, nextAt: null, quizId: 'q',
    }, ...over,
  });

const event = (channel: Incoming['channel'], type: string, seq: number, data: object): Action =>
  ({ type: 'event', incoming: { channel, event: { type, seq, data, gameId: 'g', serverTime: T0 } } as unknown as Incoming });
const snapshot = (value: StateResponse): Action => ({ type: 'snapshot', response: value });
const run = (...actions: Action[]): Model => actions.reduce(reduce, initialModel);

const countdown = (seq: number, index = 0) => event('game', 'COUNTDOWN', seq, { index, total: 2, title: 'Bank hisobi', startsAt: T0, task: { type: 'CODE', points: 'STANDARD', title: 'Bank hisobi' } });
const question = (seq: number, index = 0) => event('game', 'QUESTION', seq, { index, total: 2, startsAt: T0, endsAt: T1, task });

describe('bosqichlar', () => {
  it("o'quvchi: lobbidan shohsupagacha", () => {
    let model = run(snapshot(student()), countdown(6));
    expect(model.state).toMatchObject({ status: 'COUNTDOWN', index: 0, title: 'Bank hisobi', startsAt: Date.parse(T0), endsAt: null, task: null });
    model = reduce(model, question(7));
    expect(model.state).toMatchObject({ status: 'QUESTION', task, endsAt: Date.parse(T1) });
    model = reduce(model, { type: 'submitted', taskId: 't1' });
    expect(model.state?.me?.submitted).toBe(true);
    model = reduce(model, event('game', 'GRADING', 8, { index: 0 }));
    expect(model.state).toMatchObject({ status: 'GRADING', task });
    model = reduce(model, event('game', 'REVEAL', 9, { index: 0, correct: 1 }));
    expect(model.state).toMatchObject({ status: 'REVEAL', endsAt: null, me: { round: null } });
    model = reduce(model, event('result', 'REVEAL', 9, round));
    expect(model.state?.me).toMatchObject({ score: 1900, streak: 2, round });
    model = reduce(model, event('game', 'SCOREBOARD', 10, { top: [], streaks: [] }));
    expect(model.state).toMatchObject({ status: 'SCOREBOARD', me: { round } });
    model = reduce(model, countdown(11, 1));
    expect(model.state).toMatchObject({ index: 1, me: { submitted: false, round: null, score: 1900 } });
    model = [event('game', 'PODIUM', 12, { top: [] }), event('result', 'PODIUM', 12, { rank: 1, score: 1900, players: 3, pointsToNext: null }),
      event('game', 'FINISHED', 13, { reason: 'ENDED' })].reduce(reduce, model);
    expect(model.state).toMatchObject({ status: 'FINISHED', me: { podium: { rank: 1 } } });
    expect(model.gap).toBe(false);
  });

  it("o'qituvchi: sanoq, tekshiruv, natija va reyting", () => {
    let model = run(snapshot(teacher()), countdown(6), question(7), event('host', 'ANSWER_COUNT', 7, { submitted: 1, players: 1 }));
    expect(model.state?.host?.submitted).toBe(1);
    model = [event('game', 'GRADING', 8, { index: 0 }), event('host', 'GRADING', 8, { graded: 0, submitted: 1, delayed: true })].reduce(reduce, model);
    expect(model.state?.host).toMatchObject({ graded: 0, delayed: true });
    // Davriy solishtirish "kechikyapti" belgisini o'chirib yubormaydi
    model = reduce(model, snapshot(teacher({ status: 'GRADING', index: 0, seq: 8, task })));
    expect(model.state?.host?.delayed).toBe(true);
    const reveal = { index: 0, correct: 1, partial: 0, wrong: 0, skipped: 0, missing: 0, ungraded: 0 };
    model = [event('game', 'REVEAL', 9, reveal), event('host', 'REVEAL', 9, { ...reveal, solution: 'x' })].reduce(reduce, model);
    expect(model.state?.host?.reveal?.solution).toBe('x');
    const board = { top: [{ rank: 1, nickname: 'Sevara', score: 900, rankChange: 0 }], streaks: [] };
    model = reduce(model, event('game', 'SCOREBOARD', 10, board));
    expect(model.state?.host).toMatchObject({ reveal: null, scoreboard: board });
    model = reduce(model, event('game', 'PODIUM', 11, { top: [{ rank: 1, nickname: 'Sevara', score: 900 }] }));
    expect(model.state?.host).toMatchObject({ scoreboard: null, podium: { top: [{ rank: 1 }] } });
  });

  it("lobbi hodisasi o'yin paytida bosqichni o'zgartirmaydi, ballarni saqlaydi", () => {
    const model = run(snapshot(teacher({ status: 'QUESTION', index: 0, task, seq: 7 })), event('game', 'LOBBY', 8, { playerCount: 2, locked: true }),
      event('host', 'LOBBY', 8, { locked: true, players: [{ ...player, ready: true }, { ...player, id: 'q', nickname: 'Jasur' }] }));
    expect(model.state).toMatchObject({ status: 'QUESTION', locked: true });
    expect(model.state?.host?.players.map(p => [p.nickname, p.score, p.ready])).toEqual([['Sevara', 700, true], ['Jasur', 0, false]]);
  });

  it("test savolining matni sanoqda keladi, savol ochilgach o'rnini savolning o'zi oladi", () => {
    const intro = { type: 'QUIZ', points: 'DOUBLE', title: 'Qaysi?', statement: 'Qaysi?', introSeconds: 5 };
    const opened = { id: 't2', type: 'QUIZ', points: 'DOUBLE', title: 'Qaysi?', statement: 'Qaysi?', codeBlock: '', answers: ['a', 'b'], timeLimitSeconds: 20 };
    let model = run(snapshot(student({ hasCode: false })), event('game', 'COUNTDOWN', 6, { index: 0, total: 1, title: 'Qaysi?', startsAt: T0, task: intro }));
    expect(model.state).toMatchObject({ intro, task: null, hasCode: false });
    model = reduce(model, event('game', 'QUESTION', 7, { index: 0, total: 1, startsAt: T0, endsAt: T1, task: opened }));
    expect(model.state).toMatchObject({ intro: null, task: opened });
  });

  it("lobbida turganda kod savoli qo'shilgan bo'lsa, buni sanoq aytadi", () => {
    expect(run(snapshot(student({ hasCode: false })), countdown(6)).state?.hasCode).toBe(true);
  });

  it('chiqarildi', () => {
    expect(run(snapshot(student()), event('result', 'KICKED', 5, {})).kicked).toBe(true);
  });

  it("GET /state dagi natija holatga qarab ajratiladi", () => {
    const me = student().me!;
    expect(run(snapshot(student({ status: 'SCOREBOARD', me: { ...me, result: round } }))).state?.me).toMatchObject({ round, podium: null });
    const podium = { rank: 2, score: 5, players: 3, pointsToNext: 1 };
    expect(run(snapshot(student({ status: 'FINISHED', me: { ...me, result: podium } }))).state?.me).toMatchObject({ round: null, podium });
    expect(run(snapshot(student({ status: 'COUNTDOWN', task: { type: 'CODE', points: 'STANDARD', title: 'Nomi' } }))).state).toMatchObject({ title: 'Nomi', task: null, intro: { title: 'Nomi' } });
  });
});

describe('tartib raqami', () => {
  it("eski va takroriy hodisa tashlanadi", () => {
    const model = run(snapshot(student()), countdown(6), question(7));
    expect(reduce(model, countdown(6))).toBe(model);
    expect(reduce(model, question(7))).toBe(model);
    expect(reduce(model, event('result', 'REVEAL', 6, round))).toBe(model);
  });

  it("oraliq tushib qolsa hodisa qo'llanmaydi, holat so'raladi va undan keyin davom etadi", () => {
    let model = run(snapshot(student()), question(7));
    expect(model).toMatchObject({ gap: true, state: { status: 'LOBBY', seq: 5 } });
    model = [event('game', 'GRADING', 8, { index: 0 }), { type: 'fetch' } as Action].reduce(reduce, model);
    expect(model.state?.status).toBe('LOBBY');
    model = reduce(model, snapshot(student({ status: 'GRADING', index: 0, task, seq: 8 })));
    expect(model).toMatchObject({ gap: false, state: { status: 'GRADING', seq: 8 } });
    expect(reduce(model, event('game', 'REVEAL', 9, {})).state?.status).toBe('REVEAL');
  });

  it("shaxsiy natija umumiy hodisadan oldin kelsa ham oraliq hisoblanadi", () => {
    expect(run(snapshot(student()), event('result', 'REVEAL', 6, round)).gap).toBe(true);
    expect(run(snapshot(teacher()), event('host', 'ANSWER_COUNT', 6, { submitted: 1, players: 1 })).gap).toBe(true);
  });

  it("REVEAL dan keyin darhol kimdir kirsa ham shaxsiy natija va o'qituvchi natijasi yo'qolmaydi", () => {
    const opened = { status: 'GRADING', index: 0, task, seq: 7 } as const;
    const joined = [event('game', 'REVEAL', 8, {}), event('game', 'LOBBY', 9, { playerCount: 2, locked: false })];
    const me = run(snapshot(student(opened)), ...joined, event('result', 'REVEAL', 8, round));
    expect(me).toMatchObject({ gap: false, state: { status: 'REVEAL', seq: 9, me: { score: 1900, round } } });
    const reveal = { index: 0, correct: 1, partial: 0, wrong: 0, skipped: 0, missing: 0, ungraded: 0, solution: 'x = 1' };
    expect(run(snapshot(teacher(opened)), ...joined, event('host', 'REVEAL', 8, reveal)).state?.host?.reveal).toEqual(reveal);
  });

  it("holat kelguncha hodisalar yig'iladi va javobdan keyin qo'llanadi", () => {
    const model = run({ type: 'fetch' }, countdown(6), question(7), snapshot(student()));
    expect(model).toMatchObject({ gap: false, buffer: null, state: { status: 'QUESTION', seq: 7 } });
  });

  it("javobda bor hodisalar ikki marta qo'llanmaydi", () => {
    const model = run({ type: 'fetch' }, countdown(6), snapshot(student({ status: 'QUESTION', index: 0, task, seq: 7 })));
    expect(model.state).toMatchObject({ status: 'QUESTION', seq: 7 });
  });

  it("kechikkan javob oldinga o'tgan ekranni orqaga qaytarmaydi", () => {
    const model = run(snapshot(student()), { type: 'fetch' }, countdown(6), question(7), snapshot(student()));
    expect(model.state).toMatchObject({ status: 'QUESTION', seq: 7 });
  });

  it("so'rov ketgandan keyin kelgan sanoq eskiroq javob bilan kamaymaydi", () => {
    const state = teacher({ status: 'QUESTION', index: 0, task, seq: 7 });
    const model = run(snapshot(state), { type: 'fetch' }, event('host', 'ANSWER_COUNT', 7, { submitted: 1, players: 1 }), snapshot(state));
    expect(model.state?.host?.submitted).toBe(1);
  });

  it("javob yig'ilgan hodisalardan ham eski bo'lsa yana so'raladi", () => {
    expect(run({ type: 'fetch' }, question(9), snapshot(student())).gap).toBe(true);
  });

  it("so'rov o'tmasa ekrandagi holat qoladi", () => {
    const model = run(snapshot(student()), { type: 'fetch' }, { type: 'fetch-failed' }, countdown(6));
    expect(model).toMatchObject({ buffer: null, state: { status: 'COUNTDOWN' } });
  });

  it("boshqa savolga berilgan javob joriy savolni yopmaydi", () => {
    const model = run(snapshot(student({ status: 'QUESTION', index: 0, task, seq: 7 })), { type: 'submitted', taskId: 'eski' });
    expect(model.state?.me?.submitted).toBe(false);
  });
});

describe('xona sozlamalari', () => {
  const hidden = { id: 't1', type: 'QUIZ', points: 'STANDARD', title: '', answers: ['', '', ''], timeLimitSeconds: 20, textHidden: true };
  const full: PublicTask = { id: 't1', type: 'QUIZ', points: 'STANDARD', title: 'Qaysi?', statement: 'Qaysi?', codeBlock: 'x = 1', answers: ['a', 'b', 'c'], timeLimitSeconds: 20 };
  const intro = { type: 'QUIZ', points: 'STANDARD', title: '', introSeconds: 5, textHidden: true };
  const reading = (seq: number) => event('game', 'COUNTDOWN', seq, { index: 0, total: 2, title: '', startsAt: T0, task: intro });
  const opened = (seq: number) => event('game', 'QUESTION', seq, { index: 0, total: 2, startsAt: T0, endsAt: T1, task: hidden });

  it("matn yashirilgan: telefonda bo'sh, proyektor to'lig'ini alohida oladi", () => {
    const phone = run(snapshot(student()), reading(6), opened(7));
    expect(phone.state).toMatchObject({ title: '', task: { statement: '', codeBlock: '', answers: ['', '', ''], textHidden: true } });
    expect(run(snapshot(student({ status: 'QUESTION', index: 0, task: hidden as unknown as PublicTask }))).state?.task).toMatchObject({ statement: '', codeBlock: '' });

    let projector = run(snapshot(teacher()), reading(6), event('host', 'TASK', 6, { task: { ...intro, title: 'Qaysi?', statement: 'Qaysi?', textHidden: undefined } }));
    expect(projector.state).toMatchObject({ title: 'Qaysi?', intro: { statement: 'Qaysi?', introSeconds: 5 }, task: null });
    projector = [opened(7), event('host', 'TASK', 7, { task: full })].reduce(reduce, projector);
    expect(projector.state).toMatchObject({ title: 'Qaysi?', intro: null, task: full });
    expect(projector.gap).toBe(false);
  });

  it("avtomatik davom etish vaqti keyingi bosqichda o'chadi", () => {
    const settings = { showText: true, shuffleTasks: false, shuffleAnswers: false, autoplay: true, giveNicknames: false };
    let model = run(snapshot(teacher({ status: 'REVEAL', index: 0 })), event('host', 'SETTINGS', 5, { settings, nextAt: T1 }));
    expect(model.state?.host).toMatchObject({ settings, nextAt: Date.parse(T1) });
    model = reduce(model, event('game', 'SCOREBOARD', 6, { top: [], streaks: [] }));
    expect(model.state?.host).toMatchObject({ settings, nextAt: null });
    // Kimdir kirsa bosqich ham, vaqt ham o'zgarmaydi
    model = [event('host', 'SETTINGS', 6, { settings, nextAt: T1 }), event('game', 'LOBBY', 7, { playerCount: 1, locked: false })].reduce(reduce, model);
    expect(model.state?.host?.nextAt).toBe(Date.parse(T1));
  });
});
