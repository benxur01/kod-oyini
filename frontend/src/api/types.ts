import type { components } from './schema';

type Schemas = components['schemas'];

/** OpenAPI javob maydonlarini "bo'lmasligi mumkin" deb yozadi, aslida hammasi keladi (null bo'lsa, shu yerda aytiladi). */
type Full<T> = { [K in keyof T]-?: NonNullable<T[K]> extends (infer I)[] ? Full<I>[]
  : NonNullable<T[K]> extends object ? Full<NonNullable<T[K]>> : NonNullable<T[K]> };
type Nullable<T, K extends keyof T> = Omit<T, K> & { [P in K]: T[P] | null };

export type GameStatus = NonNullable<Schemas['StateResponse']['status']>;
export type Teacher = Full<Schemas['TeacherResponse']>;
export type AuthResponse = Full<Schemas['AuthResponse']>;
export type QuizSummary = Nullable<Full<Schemas['QuizSummary']>, 'lastPlayedAt'>;
export type QuizPage = Omit<Full<Schemas['QuizPage']>, 'items'> & { items: QuizSummary[] };
export type Quiz = Full<Schemas['QuizResponse']>;
export type Task = Full<Schemas['TaskResponse']>;
/** Yuboriladigan savol: qolgan maydonlarni server o'zi beradi. */
export type TaskInput = Omit<Task, 'id' | 'version' | 'position'>;
export type CheckResult = Full<Schemas['CheckResult']>;
export type CheckedTest = CheckResult['tests'][number];
export type LibraryTask = Full<Schemas['LibraryItem']>;
export type CreatedGame = Full<Schemas['CreatedGame']>;
export type GameSummary = Nullable<Full<Schemas['GameSummary']>, 'quizId' | 'pin' | 'startedAt' | 'finishedAt'>;
export type GamePage = Omit<Full<Schemas['GamePage']>, 'items'> & { items: GameSummary[] };
export type JoinResponse = Full<Schemas['JoinResponse']>;
export type Command = Schemas['Command'];
export type SubmissionInput = Schemas['SubmissionInput'];
export type HostPlayer = Full<Schemas['HostPlayer']>;
export type HostReveal = Full<Schemas['HostReveal']>;
export type Scoreboard = Full<Schemas['Scoreboard']>;
export type Podium = Full<Schemas['Podium']>;
export type PodiumResult = Nullable<Full<Schemas['PlayerPodium']>, 'pointsToNext'>;
export type SubmissionItem = Nullable<Full<Schemas['SubmissionItem']>, 'code'>;
export type TaskSubmissions = Omit<Full<Schemas['TaskSubmissions']>, 'submissions'> & { submissions: SubmissionItem[] };

/** MISSING faqat o'quvchi natijasida: javob yuborilmagan. */
export type AnswerStatus = SubmissionItem['status'] | 'MISSING';
export type RoundResult = Omit<Nullable<Full<Schemas['PlayerResult']>, 'nextNickname' | 'pointsToNext'>, 'status'>
  & { status: AnswerStatus };

/** Savolning o'quvchiga ko'rinadigan qismi. COUNTDOWN da faqat nomi keladi, u `GameState.title` da turadi. */
export type PublicTask = Full<Schemas['PublicTask']>;

/** GET /state. OpenAPI da `result` va `scoreboard` umumiy tur, qaysi biri ekani `status` ga bog'liq. */
export type StateResponse = Omit<Full<Schemas['StateResponse']>, 'startsAt' | 'endsAt' | 'task' | 'me' | 'host'> & {
  startsAt: string | null;
  endsAt: string | null;
  task: PublicTask | { title: string } | null;
  me: {
    playerId: string; nickname: string; score: number; streak: number; submitted: boolean;
    result: RoundResult | PodiumResult | null;
  } | null;
  host: {
    players: HostPlayer[]; submitted: number; gradedCount: number;
    reveal: HostReveal | null; scoreboard: Scoreboard | Podium | null;
    joinCode: string | null; joinAddress: string | null; judgeWorking: boolean;
  } | null;
};

interface AnswerCounts {
  correct: number; partial: number; wrong: number; skipped: number; missing: number; ungraded: number;
}
export type PlayerRow = AnswerCounts & { rank: number; nickname: string; score: number };
export type TaskRow = AnswerCounts & { index: number; title: string; averageSeconds: number | null };

/** Hisobot. Shu manzil CSV ham bergani uchun OpenAPI da turi yo'q. */
export interface Report {
  gameId: string;
  quizTitle: string;
  startedAt: string | null;
  finishedAt: string | null;
  players: PlayerRow[];
  tasks: TaskRow[];
}
