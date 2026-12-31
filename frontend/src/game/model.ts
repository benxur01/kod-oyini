import type {
  GameSettings, GameStatus, HostPlayer, HostReveal, IntroTask, Podium, PodiumResult, PublicTask, RoundResult, Scoreboard, StateResponse,
} from '../api/types';
import type { GameEvent, HostEvent, Incoming, ResultEvent } from './events';

/** Ekran shundan chiziladi. GET /state va hodisalar bir xil ko'rinishga keltiriladi. */
export interface GameState {
  gameId: string;
  quizTitle: string;
  pin: string;
  status: GameStatus;
  /** 0 dan boshlanadi, LOBBY da -1 */
  index: number;
  total: number;
  locked: boolean;
  /** Server soatida, millisekund */
  startsAt: number | null;
  endsAt: number | null;
  title: string;
  /** Faqat COUNTDOWN da */
  intro: IntroTask | null;
  /** Faqat QUESTION, GRADING va REVEAL da */
  task: PublicTask | null;
  /** O'yinda kod savoli bormi: bo'lmasa telefon Pythonni yuklamaydi */
  hasCode: boolean;
  seq: number;
  /** Shu bosqichni ochgan hodisa raqami. LOBBY (kimdir kirdi) `seq` ni oshiradi, lekin bosqichni almashtirmaydi. */
  phaseSeq: number;
  me: Me | null;
  host: Host | null;
}

export interface Me {
  playerId: string;
  nickname: string;
  score: number;
  streak: number;
  submitted: boolean;
  /** REVEAL va SCOREBOARD da */
  round: RoundResult | null;
  /** PODIUM va FINISHED da */
  podium: PodiumResult | null;
}

export interface Host {
  players: HostPlayer[];
  submitted: number;
  graded: number;
  /** Tekshiruv 10 soniyadan oshdi */
  delayed: boolean;
  reveal: HostReveal | null;
  scoreboard: Scoreboard | null;
  podium: Podium | null;
  /** QR havolasidagi kod, tugagan o'yinda null */
  joinCode: string | null;
  /** O'quvchilar ochadigan sayt, serverda sozlanmagan bo'lsa null */
  joinAddress: string | null;
  judgeWorking: boolean;
  settings: GameSettings;
  /** Server o'zi davom ettiradigan vaqt (server soatida, ms), avtomatik davom etish o'chiq bo'lsa null */
  nextAt: number | null;
  quizId: string | null;
}

export interface Model {
  state: GameState | null;
  /** Hodisa tushib qoldi: GET /state kelmaguncha yangi hodisalar qo'llanmaydi. */
  gap: boolean;
  /** So'rov ketgan paytdan beri kelgan hodisalar: javob ulardan eskiroq bo'lishi mumkin. */
  buffer: Incoming[] | null;
  kicked: boolean;
}

export type Action =
  | { type: 'event'; incoming: Incoming }
  | { type: 'fetch' }
  | { type: 'fetch-failed' }
  | { type: 'snapshot'; response: StateResponse }
  | { type: 'submitted'; taskId: string };

export const initialModel: Model = { state: null, gap: false, buffer: null, kicked: false };

export function reduce(model: Model, action: Action): Model {
  switch (action.type) {
    case 'fetch':
      return { ...model, buffer: [] };
    case 'fetch-failed':
      return { ...model, buffer: null };
    case 'snapshot':
      return onSnapshot(model, fromResponse(action.response));
    case 'submitted': {
      const { state } = model;
      if (!state?.me || state.task?.id !== action.taskId) return model;
      return { ...model, state: { ...state, me: { ...state.me, submitted: true } } };
    }
    case 'event': {
      const next = onEvent(model, action.incoming);
      return next.buffer ? { ...next, buffer: [...next.buffer, action.incoming] } : next;
    }
  }
}

function onSnapshot(model: Model, snapshot: GameState): Model {
  const { state, gap, buffer } = model;
  // So'rov ketgandan keyin kelgan hodisalar bilan ekran oldinga o'tib ketgan.
  if (state && !gap && snapshot.seq < state.seq) return { ...model, buffer: null };
  // "Kechikyapti" belgisi GET /state da yo'q, faqat hodisada keladi.
  const delayed = state?.host?.delayed && snapshot.status === 'GRADING' && snapshot.index === state.index;
  const host = snapshot.host && { ...snapshot.host, delayed: delayed ?? false };
  const start: Model = { ...model, state: { ...snapshot, host }, gap: false, buffer: null };
  return (buffer ?? []).reduce(onEvent, start);
}

function onEvent(model: Model, incoming: Incoming): Model {
  const { channel, event } = incoming;
  if (channel === 'result' && event.type === 'KICKED') return { ...model, kicked: true };
  const { state } = model;
  if (!state || model.gap) return { ...model, gap: true };

  if (channel === 'game') {
    if (event.seq <= state.seq) return model;
    if (event.seq > state.seq + 1) return { ...model, gap: true };
    return { ...model, state: onGameEvent({ ...state, seq: event.seq }, event) };
  }
  // host va result hodisalari raqamni oshirmaydi: oldingi umumiy hodisa allaqachon kelgan bo'lishi kerak. Ular
  // boshqa yo'ldan keladi: REVEAL dan keyin darhol kimdir kirsa, uning LOBBY si shaxsiy natijadan oldin yetib keladi.
  if (event.seq < state.phaseSeq) return model;
  if (event.seq > state.seq) return { ...model, gap: true };
  return { ...model, state: channel === 'host' ? onHostEvent(state, event) : onResultEvent(state, event) };
}

function onGameEvent(current: GameState, event: GameEvent): GameState {
  if (event.type === 'LOBBY') return { ...current, locked: event.data.locked };
  // Yangi bosqichning vaqtini server alohida, SETTINGS hodisasida aytadi.
  const state = { ...current, phaseSeq: event.seq, host: current.host && { ...current.host, nextAt: null } };
  const { me, host } = state;
  switch (event.type) {
    case 'COUNTDOWN':
      return {
        ...state, status: 'COUNTDOWN', index: event.data.index, total: event.data.total, title: event.data.title,
        intro: event.data.task, task: null, startsAt: Date.parse(event.data.startsAt), endsAt: null,
        // Lobbida turganda o'yinga kod savoli qo'shilgan bo'lishi mumkin.
        hasCode: state.hasCode || event.data.task.type === 'CODE',
        me: me && { ...me, submitted: false, round: null, podium: null },
        host: host && { ...host, submitted: 0, graded: 0, delayed: false, reveal: null, scoreboard: null, podium: null },
      };
    case 'QUESTION':
      return {
        ...state, status: 'QUESTION', index: event.data.index, total: event.data.total, title: event.data.task.title,
        intro: null, task: withText(event.data.task), startsAt: Date.parse(event.data.startsAt), endsAt: Date.parse(event.data.endsAt),
      };
    case 'GRADING':
      return { ...state, status: 'GRADING' };
    case 'REVEAL':
      return { ...state, status: 'REVEAL', startsAt: null, endsAt: null };
    case 'SCOREBOARD':
      return { ...state, status: 'SCOREBOARD', task: null, host: host && { ...host, reveal: null, scoreboard: event.data } };
    case 'PODIUM':
      return {
        ...state, status: 'PODIUM', task: null, startsAt: null, endsAt: null, me: me && { ...me, round: null },
        host: host && { ...host, reveal: null, scoreboard: null, podium: event.data },
      };
    case 'FINISHED':
      return {
        ...state, status: 'FINISHED', task: null, startsAt: null, endsAt: null, me: me && { ...me, round: null },
      };
  }
}

function onHostEvent(state: GameState, event: HostEvent): GameState {
  const { host } = state;
  if (!host) return state;
  switch (event.type) {
    case 'LOBBY': {
      const scores = new Map(host.players.map(p => [p.id, p.score]));
      const players = event.data.players.map(p => ({ ...p, score: scores.get(p.id) ?? 0 }));
      return { ...state, locked: event.data.locked, host: { ...host, players } };
    }
    case 'ANSWER_COUNT':
      return { ...state, host: { ...host, submitted: event.data.submitted } };
    case 'GRADING':
      return { ...state, host: { ...host, graded: event.data.graded, submitted: event.data.submitted, delayed: event.data.delayed } };
    case 'REVEAL':
      return { ...state, host: { ...host, reveal: event.data } };
    case 'TASK': {
      const { task } = event.data;
      return 'id' in task ? { ...state, task, title: task.title } : { ...state, intro: task, title: task.title };
    }
    case 'SETTINGS':
      return { ...state, host: { ...host, settings: event.data.settings, nextAt: time(event.data.nextAt) } };
  }
}

function onResultEvent(state: GameState, event: ResultEvent): GameState {
  const { me } = state;
  if (!me) return state;
  switch (event.type) {
    case 'REVEAL':
      return { ...state, me: { ...me, score: event.data.score, streak: event.data.streak, round: event.data } };
    case 'PODIUM':
      return { ...state, me: { ...me, score: event.data.score, podium: event.data } };
    case 'KICKED':
      return state;
  }
}

const time = (text: string | null) => text === null ? null : Date.parse(text);

/** Matni yashirilgan savolda maydonlar umuman kelmaydi: ekranlar ularni bo'sh matn deb oladi. */
const withText = (task: PublicTask): PublicTask =>
  task.type !== 'CODE' && task.textHidden ? { ...task, statement: '', codeBlock: '' } : task;

export function fromResponse(r: StateResponse): GameState {
  const isFinal = r.status === 'PODIUM' || r.status === 'FINISHED';
  return {
    gameId: r.gameId, quizTitle: r.quizTitle, pin: r.pin, status: r.status, index: r.index, total: r.total,
    locked: r.locked, startsAt: time(r.startsAt), endsAt: time(r.endsAt), title: r.task?.title ?? '',
    intro: r.task && !('id' in r.task) ? r.task : null, task: r.task && 'id' in r.task ? withText(r.task) : null, hasCode: r.hasCode, seq: r.seq, phaseSeq: r.seq,
    me: r.me && {
      playerId: r.me.playerId, nickname: r.me.nickname, score: r.me.score, streak: r.me.streak, submitted: r.me.submitted,
      round: isFinal ? null : r.me.result as RoundResult | null,
      podium: isFinal ? r.me.result as PodiumResult | null : null,
    },
    host: r.host && {
      players: r.host.players, submitted: r.host.submitted, graded: r.host.gradedCount, delayed: false,
      reveal: r.host.reveal,
      scoreboard: isFinal ? null : r.host.scoreboard as Scoreboard | null,
      podium: isFinal ? r.host.scoreboard as Podium | null : null,
      joinCode: r.host.joinCode, joinAddress: r.host.joinAddress, judgeWorking: r.host.judgeWorking,
      settings: r.host.settings, nextAt: time(r.host.nextAt), quizId: r.host.quizId,
    },
  };
}
