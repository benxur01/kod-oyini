import { useSyncExternalStore } from 'react';
import { request, type Download } from '../api/http';
import { createSession } from '../api/session';
import type {
  Command, CreatedGame, GamePage, LibraryTask, Quiz, QuizPage, Report, StateResponse, Task, TaskSubmissions,
} from '../api/types';
import type { TasksApi } from './quiz/store';

export const session = createSession();

export const useTeacher = () => useSyncExternalStore(session.subscribe, session.getTeacher);

export type HostAction = 'start' | 'stop' | 'next' | 'end';

export const teacherApi = {
  quizzes: (q: string, page: number, size: number, signal?: AbortSignal) =>
    session.call<QuizPage>('GET', `/api/quizzes?${new URLSearchParams({ q, page: String(page), size: String(size) })}`, { ...(signal && { signal }) }),
  library: () => session.call<LibraryTask[]>('GET', '/api/library/tasks'),
  createGame: (quizId: string) => session.call<CreatedGame>('POST', '/api/games', { body: { quizId } }),
  state: (id: string) => session.call<StateResponse>('GET', `/api/games/${id}/state`),
  command: (id: string, action: HostAction, body: Command) => session.call<void>('POST', `/api/games/${id}/${action}`, { body }),
  lock: (id: string, locked: boolean) => session.call<void>('PUT', `/api/games/${id}/lock`, { body: { locked } }),
  kickAll: (id: string, playerIds: string[]) => session.call<void>('POST', `/api/games/${id}/players/remove`, { body: { playerIds } }),
  kick: (id: string, playerId: string) => session.call<void>('DELETE', `/api/games/${id}/players/${playerId}`),
  submissions: (id: string, taskId: string) => session.call<TaskSubmissions>('GET', `/api/games/${id}/tasks/${taskId}/submissions`),

  games: (state: 'open' | 'finished', page: number, size: number) =>
    session.call<GamePage>('GET', `/api/games?${new URLSearchParams({ state, page: String(page), size: String(size) })}`),
  deleteGame: (gameId: string) => session.call<void>('DELETE', `/api/games/${gameId}`),
  report: (gameId: string) => session.call<Report>('GET', `/api/games/${gameId}/report`),
  reportFile: (gameId: string, view: 'players' | 'tasks') =>
    session.call<Download>('GET', `/api/games/${gameId}/report?view=${view}`, { file: 'text/csv' }),

  quiz: (id: string) => session.call<Quiz>('GET', `/api/quizzes/${id}`),
  renameQuiz: (id: string, title: string) => session.call<Quiz>('PATCH', `/api/quizzes/${id}`, { body: { title } }),
  deleteQuiz: (id: string) => session.call<void>('DELETE', `/api/quizzes/${id}`),

  /** Yarim yaratilgan bo'sh o'yin ro'yxatda qolib ketmasin: savollar qo'shilmasa, o'yin ham o'chiriladi. */
  async createQuiz(title: string, libraryIds: string[]): Promise<Quiz> {
    const quiz = await session.call<Quiz>('POST', '/api/quizzes', { body: { title } });
    if (!libraryIds.length) return quiz;
    try {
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
  };
};

export const requestReset = (email: string) => request<void>('POST', '/api/auth/password/forgot', { body: { email } });
export const resetPassword = (token: string, password: string) =>
  request<void>('POST', '/api/auth/password/reset', { body: { token, password } });
