import type { components } from './schema';

type Schemas = components['schemas'];

/** OpenAPI javob maydonlarini "bo'lmasligi mumkin" deb yozadi, aslida hammasi keladi (null bo'lsa, shu yerda aytiladi). */
type Full<T> = { [K in keyof T]-?: NonNullable<T[K]> extends (infer I)[] ? Full<I>[]
  : NonNullable<T[K]> extends object ? Full<NonNullable<T[K]>> : NonNullable<T[K]> };
type Nullable<T, K extends keyof T> = Omit<T, K> & { [P in K]: T[P] | null };

export type GameStatus = NonNullable<Schemas['StateResponse']['status']>;
export type Teacher = Full<Schemas['TeacherResponse']>;
export type AuthResponse = Full<Schemas['AuthResponse']>;
/** `first`: birinchi savol, savolsiz o'yinda null */
export type QuizSummary = Nullable<Full<Schemas['QuizSummary']>, 'lastPlayedAt' | 'first'>;
export type QuizStats = Full<Schemas['QuizStats']>;
export type QuizPage = Omit<Full<Schemas['QuizPage']>, 'items'> & { items: QuizSummary[] };
export type Quiz = Full<Schemas['QuizResponse']>;
export type Task = Full<Schemas['TaskResponse']>;
export type TaskType = Task['type'];
export type PointsMode = Task['points'];
/** Yuboriladigan savol: qolgan maydonlarni server o'zi beradi. */
export type TaskInput = Omit<Task, 'id' | 'version' | 'position'>;
export type CheckResult = Full<Schemas['CheckResult']>;
export type CheckedTest = CheckResult['tests'][number];
export type LibraryTask = Full<Schemas['LibraryItem']>;
/** Tayyor topshiriqning hammaga ochiq qismi. */
export type CatalogItem = Full<Schemas['CatalogItem']>;
export type CreatedGame = Full<Schemas['CreatedGame']>;
export type GameSummary = Nullable<Full<Schemas['GameSummary']>, 'quizId' | 'pin' | 'startedAt' | 'finishedAt' | 'correctPercent'>;
/** Xona sozlamalari (docs/api.md, "Xona sozlamalari") */
export type GameSettings = Full<Schemas['GameSettings']>;
export type PinInfo = Full<Schemas['PinInfo']>;
export type GamePage = Omit<Full<Schemas['GamePage']>, 'items'> & { items: GameSummary[] };
export type JoinResponse = Full<Schemas['JoinResponse']>;
export type Command = Schemas['Command'];
export type SubmissionInput = Schemas['SubmissionInput'];
export type HostPlayer = Full<Schemas['HostPlayer']>;
/** `answers`: test savolida har javobni nechta o'quvchi tanlagani, kod savolida null */
export type HostReveal = Nullable<Full<Schemas['HostReveal']>, 'answers'>;
export type Scoreboard = Full<Schemas['Scoreboard']>;
export type Podium = Full<Schemas['Podium']>;
export type PodiumResult = Nullable<Full<Schemas['PlayerPodium']>, 'pointsToNext'>;
export type SubmissionItem = Nullable<Full<Schemas['SubmissionItem']>, 'code' | 'answer'>;
export type TaskSubmissions = Omit<Full<Schemas['TaskSubmissions']>, 'submissions'> & { submissions: SubmissionItem[] };

/** MISSING faqat o'quvchi natijasida: javob yuborilmagan. */
export type AnswerStatus = SubmissionItem['status'] | 'MISSING';
/** `answer` va `correctAnswers` faqat test savolida. */
export type RoundResult = Omit<Nullable<Full<Schemas['PlayerResult']>, 'nextNickname' | 'pointsToNext' | 'answer' | 'correctAnswers'>, 'status'>
  & { status: AnswerStatus };

/** Savolning o'quvchiga ko'rinadigan qismi. Serverda bitta tur, qaysi maydonlar kelishi savol turiga bog'liq. */
interface OpenTask {
  id: string;
  points: PointsMode;
  title: string;
  statement: string;
  timeLimitSeconds: number;
}
export type CodeTask = OpenTask & { type: 'CODE'; starterCode: string; sampleCheck: string; sampleOutput: string };
/** Javoblar faqat matn: qaysi biri to'g'riligi natija chiqquncha kelmaydi. */
export type ChoiceTask = OpenTask & {
  type: Exclude<TaskType, 'CODE'>; codeBlock: string; answers: string[];
  /** Matn faqat proyektorda: savol, kod va javoblar matni bo'sh, javoblarning faqat soni bor */
  textHidden?: boolean;
};
export type PublicTask = CodeTask | ChoiceTask;

/** COUNTDOWN da: kod savolining nomi, test savolining matni ham (savol ochilishidan `introSeconds` oldin ko'rsatiladi). */
export interface IntroTask {
  type: TaskType;
  points: PointsMode;
  title: string;
  statement?: string;
  introSeconds?: number;
  textHidden?: boolean;
}

/** GET /state. OpenAPI da `result` va `scoreboard` umumiy tur, qaysi biri ekani `status` ga bog'liq. */
export type StateResponse = Omit<Full<Schemas['StateResponse']>, 'startsAt' | 'endsAt' | 'task' | 'me' | 'host'> & {
  startsAt: string | null;
  endsAt: string | null;
  task: PublicTask | IntroTask | null;
  me: {
    playerId: string; nickname: string; score: number; streak: number; submitted: boolean;
    result: RoundResult | PodiumResult | null;
  } | null;
  host: {
    players: HostPlayer[]; submitted: number; gradedCount: number;
    reveal: HostReveal | null; scoreboard: Scoreboard | Podium | null;
    joinCode: string | null; joinAddress: string | null; judgeWorking: boolean;
    settings: GameSettings;
    /** Avtomatik davom etishda server keyingi bosqichga o'tadigan vaqt */
    nextAt: string | null;
    quizId: string | null;
  } | null;
};

interface AnswerCounts {
  correct: number; partial: number; wrong: number; skipped: number; missing: number; ungraded: number;
}
export interface PlayerAnswer {
  /** Savol tartibi, 0 dan */
  index: number;
  status: AnswerStatus;
  answer: number | null;
  points: number;
}
/** `answers`: har savolga javobi. O'quvchi kirguncha yopilgan savollar yo'q */
export type PlayerRow = AnswerCounts & { rank: number; nickname: string; score: number; answers: PlayerAnswer[] };
export type TaskRow = AnswerCounts & {
  index: number; title: string; averageSeconds: number | null; type: TaskType;
  /** Test savolida javoblar va ularni tanlaganlar soni, kod savolida null */
  answers: { text: string; correct: boolean; count: number }[] | null;
  points: PointsMode;
  gameTaskId: string;
  /** Test savolida to'liq matni, kod savolida nomi */
  text: string;
};

/** Hisobot. Shu manzil CSV ham bergani uchun OpenAPI da turi yo'q. */
export interface Report {
  gameId: string;
  quizTitle: string;
  startedAt: string | null;
  finishedAt: string | null;
  players: PlayerRow[];
  tasks: TaskRow[];
  /** Boshlanganidan oxirgi savol yopilgunicha */
  durationSeconds: number | null;
  /** O'yin o'chirilgan bo'lsa null */
  quizId: string | null;
  settings: GameSettings;
}
