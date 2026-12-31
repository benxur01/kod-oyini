import { request, type Download } from '../api/http';
import { session } from '../api/session';
import type {
  Command, CreatedGame, GamePage, GameSettings, LibraryTask, Quiz, QuizPage, QuizStats, Report, StateResponse, Task, TaskSubmissions,
} from '../api/types';
import { DEFAULT_TITLE, type TasksApi } from './quiz/store';

export type HostAction = 'start' | 'stop' | 'next' | 'end';
export type QuizSort = 'updated' | 'title';

export const teacherApi = {
  quizzes: (q: string, sort: QuizSort, page: number, size: number, signal?: AbortSignal) =>
    session.call<QuizPage>('GET', `/api/quizzes?${new URLSearchParams({ q, sort, page: String(page), size: String(size) })}`, { ...(signal && { signal }) }),
  library: () => session.call<LibraryTask[]>('GET', '/api/library/tasks'),
  createGame: (quizId: string, settings: GameSettings) => session.call<CreatedGame>('POST', '/api/games', { body: { quizId, settings } }),
  settings: (id: string, settings: GameSettings) => session.call<void>('PUT', `/api/games/${id}/settings`, { body: settings }),
  state: (id: string) => session.call<StateResponse>('GET', `/api/games/${id}/state`),
  command: (id: string, action: HostAction, body: Command) => session.call<void>('POST', `/api/games/${id}/${action}`, { body }),
  lock: (id: string, locked: boolean) => session.call<void>('PUT', `/api/games/${id}/lock`, { body: { locked } }),
  kickAll: (id: string, playerIds: string[]) => session.call<void>('POST', `/api/games/${id}/players/remove`, { body: { playerIds } }),
  kick: (id: string, playerId: string) => session.call<void>('DELETE', `/api/games/${id}/players/${playerId}`),
  submissions: (id: string, taskId: string) => session.call<TaskSubmissions>('GET', `/api/games/${id}/tasks/${taskId}/submissions`),

  games: (state: 'open' | 'finished', page: number, size: number, quizId?: string) =>
    session.call<GamePage>('GET', `/api/games?${new URLSearchParams({ state, page: String(page), size: String(size), ...(quizId && { quizId }) })}`),
  deleteGame: (gameId: string) => session.call<void>('DELETE', `/api/games/${gameId}`),
  report: (gameId: string) => session.call<Report>('GET', `/api/games/${gameId}/report`),
  reportFile: (gameId: string, view: 'players' | 'tasks') =>
    session.call<Download>('GET', `/api/games/${gameId}/report?view=${view}`, { file: 'text/csv' }),

  quiz: (id: string) => session.call<Quiz>('GET', `/api/quizzes/${id}`),
  quizStats: (id: string) => session.call<QuizStats>('GET', `/api/quizzes/${id}/stats`),
  /** @param key shu kalit bilan qaytarilgan so'rov ikkinchi nusxa yaratmaydi: birinchisining javobi yo'qolgan bo'lishi mumkin */
  copyQuiz: (id: string, key: string) => session.call<Quiz>('POST', `/api/quizzes/${id}/copy`, { body: { key } }),
  renameQuiz: (id: string, title: string) => session.call<Quiz>('PATCH', `/api/quizzes/${id}`, { body: { title } }),
  describeQuiz: (id: string, title: string, description: string) => session.call<Quiz>('PATCH', `/api/quizzes/${id}`, { body: { title, description } }),
  deleteQuiz: (id: string) => session.call<void>('DELETE', `/api/quizzes/${id}`),

  /** Tayyor savollardan. Yarim yaratilgan bo'sh o'yin ro'yxatda qolib ketmasin: savollar qo'shilmasa, o'yin ham o'chiriladi. */
  async createFrom(libraryIds: string[], key: string): Promise<Quiz> {
    const quiz = await session.call<Quiz>('POST', '/api/quizzes', { body: { title: DEFAULT_TITLE, key } });
    try {
      // Oldingi urinishda o'yin savollari bilan yaratilgan, faqat javobi yetib kelmagan bo'lsa, ular ikkilanmaydi.
      if (quiz.tasks.length) return quiz;
      await session.call<Task[]>('POST', `/api/quizzes/${quiz.id}/tasks/import`, { body: { libraryIds } });
    } catch (error) {
      await session.call('DELETE', `/api/quizzes/${quiz.id}`).catch(() => undefined);
      throw error;
    }
    return quiz;
  },
};

/** Tekshiruvchi 25 soniyagacha kutadi (docs/api.md), tarmoq uchun ustama bilan. */
const CHECK_TIMEOUT = 35_000;

/** Bitta o'yinning savollari: muharrir shu orqali saqlaydi. */
export const tasksApi = (quizId: string): TasksApi => {
  const path = `/api/quizzes/${quizId}/tasks`;
  return {
    load: () => teacherApi.quiz(quizId),
    create: input => session.call('POST', path, { body: input }),
    update: (id, version, input) => session.call('PUT', `${path}/${id}`, { body: { ...input, version } }),
    remove: id => session.call('DELETE', `${path}/${id}`),
    reorder: taskIds => session.call('PUT', `${path}/order`, { body: { taskIds } }),
    importTasks: libraryIds => session.call('POST', `${path}/import`, { body: { libraryIds } }),
    check: id => session.call('POST', `${path}/${id}/check`, { timeout: CHECK_TIMEOUT }),
    describe: (title, description) => teacherApi.describeQuiz(quizId, title, description),
  };
};

/** Hali serverda yo'q o'yin: muharrir `begin` ni birinchi yozuvda chaqiradi, shundan keyin odatdagidek ishlaydi. */
export function newQuizApi(): TasksApi {
  let api: TasksApi | null = null;
  /** Javob yo'lda yo'qolsa, qayta urinish shu kalit bilan o'sha o'yinni oladi, ikkinchisi yaratilmaydi. */
  const key = crypto.randomUUID();
  const ready = (): TasksApi => {
    if (!api) throw new Error("O'yin hali yaratilmagan");
    return api;
  };
  return {
    load: async () => api ? api.load() : { id: '', title: DEFAULT_TITLE, description: '', updatedAt: '', tasks: [] },
    async begin(title, description) {
      const quiz = await session.call<Quiz>('POST', '/api/quizzes', { body: { title, description, key } });
      api = tasksApi(quiz.id);
      return quiz;
    },
    create: input => ready().create(input),
    update: (id, version, input) => ready().update(id, version, input),
    remove: id => ready().remove(id),
    reorder: ids => ready().reorder(ids),
    importTasks: ids => ready().importTasks(ids),
    check: id => ready().check(id),
    describe: (title, description) => ready().describe(title, description),
  };
}

export const requestReset = (email: string) => request<void>('POST', '/api/auth/password/forgot', { body: { email } });
export const resetPassword = (token: string, password: string) =>
  request<void>('POST', '/api/auth/password/reset', { body: { token, password } });
