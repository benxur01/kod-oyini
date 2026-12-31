import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { NetworkError } from '../../api/http';
import type { Quiz, Task, TaskInput } from '../../api/types';
import { storage } from '../../lib/storage';
import { draftsOf } from './drafts';
import { EditorRoute } from './EditorPage';
import { emptyFields } from './fields';
import type { TasksApi } from './store';

const { api } = vi.hoisted(() => ({
  api: {
    load: vi.fn<TasksApi['load']>(), update: vi.fn<TasksApi['update']>(),
    begin: vi.fn<NonNullable<TasksApi['begin']>>(), deleteQuiz: vi.fn<() => Promise<void>>(),
  },
}));
vi.mock('../api', () => ({ teacherApi: { deleteQuiz: api.deleteQuiz }, tasksApi: () => ({ load: api.load, update: api.update }), newQuizApi: () => ({ load: api.load, begin: api.begin }) }));

const saved: TaskInput = {
  type: 'QUIZ', points: 'STANDARD', title: '', statement: 'Tayyor savol', codeBlock: '', answers: [{ text: 'ha', correct: true }, { text: "yo'q", correct: false }],
  starterCode: '', sampleCheck: '', sampleOutput: '', hiddenTests: [], solution: '', timeLimitSeconds: 20,
};
const quiz = (id: string, tasks: Task[]): Quiz => ({ id, title: 'Sinov', description: '', updatedAt: '2026-12-29T09:32:00Z', tasks });

function later<T>() {
  let done!: (value: T) => void;
  let fail!: (error: unknown) => void;
  const promise = new Promise<T>((resolve, reject) => { done = resolve; fail = reject; });
  return { promise, done, fail };
}

let router: ReturnType<typeof createMemoryRouter>;
async function open(id: string) {
  router = createMemoryRouter([{ path: '/oqituvchi', element: <h1>O'yinlarim</h1> }, { path: '/oqituvchi/muharrir/:quizId', element: <EditorRoute /> }],
    { initialEntries: ['/oqituvchi', `/oqituvchi/muharrir/${id}`] });
  await act(async () => { render(<QueryClientProvider client={new QueryClient()}><RouterProvider router={router} /></QueryClientProvider>); });
}
const draft = () => draftsOf(storage, 'q').save({ key: 'yangi-1', id: null, version: 0, fields: { ...emptyFields('QUIZ'), statement: 'Yarim savol' }, at: '2026-12-29T09:32:00Z' });
const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
const press = (name: string) => act(async () => { click(name); });
const back = () => act(async () => { await router.navigate(-1); });
const write = (text: string) => act(async () => { fireEvent.change(screen.getByLabelText('Savol'), { target: { value: text } }); });
const asked = () => screen.queryByRole('dialog', { name: 'Tugallanmagan savol bor' }) !== null;
const left = () => screen.queryByRole('heading', { name: "O'yinlarim" }) !== null;

beforeEach(() => {
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: () => {}, removeEventListener: () => {} }));
  // jsdom'da yo'q
  Element.prototype.scrollIntoView = () => {};
  localStorage.clear();
  api.load.mockResolvedValue(quiz('q', [{ ...saved, id: 't1', version: 0, position: 0 }]));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it("Qolish bosilgan zahoti Orqaga: ikkalasi bitta chizishga tushsa ham yana so'raladi", async () => {
  draft();
  await open('q');
  await press('Yopish');
  expect(asked()).toBe(true);
  // Router holati past navbatda chiziladi: tiklanish va yangi urinish orasida sahifa chizilmaydi
  await act(async () => {
    click('Qolish');
    void router.navigate(-1);
  });
  expect(asked()).toBe(true);
  await press('Qolish');
  expect(asked()).toBe(false);
  await press('Yopish');
  expect(asked()).toBe(true);
  await press('Baribir chiqish');
  expect(left()).toBe(true);
});

const changed: Task = { ...saved, statement: 'Yangi matn', id: 't1', version: 1, position: 0 };
/** Yo'lda turgan saqlash so'rovining javobi keladi. */
const finish = async (answer: ReturnType<typeof later<Task>>, ok: boolean) => {
  if (ok) answer.done(changed);
  else answer.fail(new NetworkError());
  // Natija chiqish oynasigacha yetib borsin
  await new Promise(done => { setImmediate(done); });
};

it.each([true, false])("saqlash davomida yana Orqaga: chiqadi yoki bir marta so'raydi, saqlandi: %s", async ok => {
  const answer = later<Task>();
  api.update.mockReturnValue(answer.promise);
  await open('q');
  await write('Yangi matn');
  await press('Yopish');
  await back();
  expect([asked(), left()]).toEqual([false, false]);
  await act(() => finish(answer, ok));
  expect([asked(), left()]).toEqual([!ok, ok]);
  if (ok) return;
  await press('Qolish');
  expect([asked(), left()]).toEqual([false, false]);
});

it.each([
  { button: 'Qolish', ok: true }, { button: 'Qolish', ok: false }, { button: 'Baribir chiqish', ok: true }, { button: 'Baribir chiqish', ok: false },
])("oyna ochiqligida Orqaga, keyin $button: kechikkan natija javobni o'zgartirmaydi, saqlandi: $ok", async ({ button, ok }) => {
  const answer = later<Task>();
  api.update.mockRejectedValueOnce(new NetworkError()).mockReturnValue(answer.promise);
  await open('q');
  await write('Yangi matn');
  await press('Yopish');
  expect(asked()).toBe(true);
  await back();
  // Yangi urinish saqlashni qaytadan boshlagan, javobi hali yo'lda
  expect(api.update).toHaveBeenCalledTimes(2);
  // Natija javobdan keyin, lekin u chizilmasdan oldin keladi
  await act(async () => {
    click(button);
    await finish(answer, ok);
  });
  expect([asked(), left()]).toEqual([false, button !== 'Qolish']);
});

it("yangi o'yin serverda yaratilayotganda chiqilsa: manzil almashsa ham so'rov yo'qolmaydi", async () => {
  const created = later<Quiz>();
  api.load.mockResolvedValue(quiz('', []));
  api.begin.mockReturnValue(created.promise);
  await open('yangi');
  await write('Yarim savol');
  await press('Yopish');
  expect([asked(), left()]).toEqual([false, false]);
  await act(async () => created.done(quiz('q2', [])));
  expect(asked()).toBe(true);
  await press('Qolish');
  expect(router.state.location.pathname).toBe('/oqituvchi/muharrir/q2');
  await press('Yopish');
  await press('Baribir chiqish');
  expect(left()).toBe(true);
});
