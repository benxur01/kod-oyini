import { ApiError, hasCode, isTransient, messageOf } from '../../api/http';
import type { CheckResult, Quiz, Task, TaskInput, TaskType } from '../../api/types';
import type { Drafts } from './drafts';
import {
  convert, emptyFields, fromTask, isChoice, isUntouched, MAX_TASKS, newTest, problemsOf, reasonsOf, sameInput, serverProblems, toInput,
  type Fields, type Problems,
} from './fields';

/**
 * Savollar muharriri: o'zi saqlaydi, React'dan mustaqil.
 *
 * - Bitta savolning so'rovlari qat'iy navbat bilan ketadi: keyingisi oldingisining javobidagi versiyani oladi.
 * - Savol qo'shish, o'chirish, import va tartib butun o'yinga tegishli, ular umumiy navbatda.
 * - Yangi savol majburiy maydonlari to'lguncha qoralama: faqat shu brauzerda turadi, to'lishi bilan o'yinga qo'shiladi.
 *   Ro'yxatdagi o'rni o'zgarmaydi: server uni oxiriga qo'shadi, keyin tartib yuboriladi.
 * - Yangi o'yinning o'zi ham serverda birinchi yozuvdan keyin yaratiladi: tegilmasdan chiqib ketilsa, bo'sh o'yin qolmaydi.
 */

export interface TasksApi {
  load(): Promise<Quiz>;
  create(input: TaskInput): Promise<Task>;
  update(id: string, version: number, input: TaskInput): Promise<Task>;
  remove(id: string): Promise<void>;
  reorder(ids: string[]): Promise<void>;
  importTasks(libraryIds: string[]): Promise<Task[]>;
  check(id: string): Promise<CheckResult>;
  describe(title: string, description: string): Promise<Quiz>;
  /** Faqat hali serverda yo'q o'yinda: uni yaratadi. Qolgan so'rovlar shundan keyin ishlaydi. */
  begin?(title: string, description: string): Promise<Quiz>;
}

export type Status =
  | 'saved'
  /** Yozish to'xtashi kutilyapti */
  | 'waiting'
  | 'saving'
  /** Tarmoq yoki server xatosi, o'zi qayta uriniladi */
  | 'failed'
  /** Server qabul qilmaydigan maydon bor */
  | 'invalid'
  /** Hali o'yinga qo'shilmagan, majburiy maydonlari to'lmagan */
  | 'draft'
  /** Boshqa oynada o'zgartirilgan, o'qituvchi tanlaydi */
  | 'conflict'
  /** Boshqa oynada o'chirilgan */
  | 'gone'
  /** Oldingi safar saqlanmay qolgan tahrir topildi */
  | 'recovery';

export type Check =
  | { state: 'idle' }
  | { state: 'running' }
  | { state: 'failed'; message: string }
  | { state: 'done'; input: TaskInput; result: CheckResult };

export interface Question {
  /** O'zgarmaydigan kalit: savol serverga qo'shilganda ham shu qoladi. */
  readonly key: string;
  readonly id: string | null;
  readonly version: number;
  readonly fields: Fields;
  /** Maydonlar yozishdan boshqa yo'l bilan almashsa oshadi: kod maydonlari qaytadan yasaladi. */
  readonly revision: number;
  readonly status: Status;
  /** 'failed' sababi */
  readonly message: string;
  /** Server rad etgan maydonlar */
  readonly refused: Problems;
  /** 'conflict': boshqa oynadagi nusxa */
  readonly theirs: Task | null;
  /** 'recovery': saqlanmay qolgan nusxa va vaqti */
  readonly recovered: { fields: Fields; version: number; at: string } | null;
  readonly check: Check;
}

export interface EditorState {
  phase: 'loading' | 'ready' | 'failed' | 'missing';
  message: string;
  /** null: yangi o'yin, serverda hali yo'q */
  quizId: string | null;
  /** Yangi o'yin yaratilmadi: qoralamalar brauzerda turibdi, keyingi tahrirda yana uriniladi */
  beginFailed: boolean;
  title: string;
  description: string;
  /** Oxirgi muvaffaqiyatli saqlash */
  savedAt: string;
  questions: readonly Question[];
  order: 'saved' | 'saving' | 'failed';
}

/** Nom so'ralmasdan yaratilgan o'yin */
export const DEFAULT_TITLE = "Nomsiz o'yin";

const SAVE_DELAY = 1_000;
const ORDER_DELAY = 400;
const RETRIES = [2_000, 5_000, 15_000, 30_000];

/** Ekranga chiqmaydigan holat. */
interface Job {
  timer: ReturnType<typeof setTimeout> | undefined;
  running: Promise<void> | null;
  /** Serverdagi matn, qoralamada null */
  saved: TaskInput | null;
  failures: number;
  /** Shu matn yuborilgan, lekin javobi kelmagan: savol qo'shilib bo'lgan bo'lishi mumkin. */
  unconfirmed: TaskInput | null;
  /** Nusxa olingan paytdagi savollar (Draft.known) */
  known: string[] | undefined;
}

export class QuizEditor {
  private state: EditorState = { phase: 'loading', message: '', quizId: null, beginFailed: false, title: '', description: '', savedAt: '', questions: [], order: 'saved' };
  private readonly listeners = new Set<() => void>();
  private readonly jobs = new Map<string, Job>();
  private queue: Promise<unknown> = Promise.resolve();
  private serverOrder: string[] = [];
  private orderTimer: ReturnType<typeof setTimeout> | undefined;
  private stopped = true;
  private opening = false;
  private beginning: Promise<void> | null = null;

  constructor(private readonly api: TasksApi, private readonly drafts: Drafts) {}

  readonly subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  readonly getState = (): EditorState => this.state;

  start(): void {
    this.stopped = false;
    window.addEventListener('online', this.retry);
    if (this.state.phase === 'loading') void this.open();
    else this.state.questions.forEach(question => this.settle(question.key));
  }

  stop(): void {
    this.stopped = true;
    window.removeEventListener('online', this.retry);
    clearTimeout(this.orderTimer);
    this.jobs.forEach(job => clearTimeout(job.timer));
  }

  async open(): Promise<void> {
    if (this.opening) return;
    this.opening = true;
    this.set({ phase: 'loading' });
    try {
      const quiz = await this.api.load();
      this.jobs.clear();
      this.serverOrder = quiz.tasks.map(task => task.id);
      this.set({
        phase: 'ready', quizId: quiz.id || null, title: quiz.title, description: quiz.description, savedAt: quiz.updatedAt, order: 'saved',
        questions: this.withDrafts(quiz.tasks),
      });
      if (!quiz.id && !this.state.questions.length) this.add('QUIZ');
      this.state.questions.forEach(question => this.settle(question.key));
    } catch (error) {
      this.set({ phase: hasCode(error, 'NOT_FOUND') ? 'missing' : 'failed', message: messageOf(error) });
    } finally {
      this.opening = false;
    }
  }

  /** Serverdagi savollar va shu brauzerda saqlanmay qolganlari. */
  private withDrafts(tasks: Task[]): Question[] {
    const questions = tasks.map(task => this.adopt(task));
    const unsent: { question: Question; place: number }[] = [];
    const claimed = new Set<string>();
    for (const draft of this.drafts.all()) {
      const input = toInput(draft.fields);
      const index = questions.findIndex(question => question.id === draft.id);
      const known = questions[index];
      if (known) {
        if (sameInput(input, toInput(known.fields))) this.drafts.forget(draft.key);
        else questions[index] = { ...known, status: 'recovery', recovered: { fields: draft.fields, version: draft.version, at: draft.at } };
      } else if (draft.id !== null) {
        // Boshqa oynada o'chirilgan savolning tahriri: yo'qolmaydi, lekin o'zi ham qaytib qo'shilmaydi.
        this.jobs.set(draft.id, newJob(null));
        questions.push({ ...BLANK, key: draft.id, id: draft.id, version: draft.version, fields: draft.fields, status: 'gone' });
      } else {
        this.drafts.forget(draft.key);
        const added = tasks.find(task => !claimed.has(task.id) && !draft.known?.includes(task.id) && sameInput(input, toInput(fromTask(task))));
        if (added) {
          // Qo'shilgan, faqat javobi yetib kelmagan.
          claimed.add(added.id);
          continue;
        }
        const question = this.create(draft.fields, draft.known);
        this.jobs.get(question.key)!.unconfirmed = input;
        unsent.push({ question, place: draft.place ?? Infinity });
      }
    }
    for (const { question, place } of unsent.sort((a, b) => a.place - b.place)) questions.splice(Math.min(place, questions.length), 0, question);
    return questions;
  }

  // ---- tahrirlash

  /** Oxiriga bo'sh savol. @return savol kaliti, o'yin to'lgan bo'lsa null */
  add(type: TaskType): string | null {
    if (this.state.questions.length >= MAX_TASKS) return null;
    const question = this.create(emptyFields(type));
    this.set({ questions: [...this.state.questions, question] });
    return question.key;
  }

  /** Nusxa asl savoldan keyin turadi. To'liq savolning nusxasi darhol saqlanadi, chalasi qoralama bo'ladi. @return nusxa kaliti */
  duplicate(key: string): string | null {
    const { questions } = this.state;
    const index = questions.findIndex(question => question.key === key);
    const source = questions[index];
    if (!source || questions.length >= MAX_TASKS) return null;
    const fields = {
      ...source.fields, answers: source.fields.answers.map(answer => ({ ...answer })),
      hiddenTests: source.fields.hiddenTests.map(test => ({ ...test, uid: newTest().uid })),
    };
    const copy = this.create(fields, [...this.serverOrder]);
    this.set({ questions: questions.toSpliced(index + 1, 0, copy) });
    this.settle(copy.key);
    this.keepPlaces();
    return copy.key;
  }

  /** Shu savolning vaqtini bir xil turdagi hamma savolga qo'yadi: test savollari alohida, kod savollari alohida. @return o'zgarganlari soni */
  applyTime(key: string): number {
    const source = this.find(key);
    if (!source) return 0;
    const { type, timeLimitSeconds } = source.fields;
    const others = this.state.questions.filter(question => question.key !== key && question.status !== 'recovery' && !needsChoice(question)
      && isChoice(question.fields.type) === isChoice(type) && question.fields.timeLimitSeconds !== timeLimitSeconds);
    others.forEach(question => this.edit(question.key, { timeLimitSeconds }));
    return others.length;
  }

  changeType(key: string, type: TaskType): void {
    const question = this.find(key);
    if (!question || question.fields.type === type) return;
    this.patch(key, { fields: convert(question.fields, type).fields, refused: {}, revision: question.revision + 1, check: { state: 'idle' } });
    this.settle(key);
  }

  edit(key: string, change: Partial<Fields>): void {
    const question = this.find(key);
    if (!question) return;
    this.patch(key, { fields: { ...question.fields, ...change }, refused: {} });
    this.settle(key);
  }

  /** Yozilgan matnni brauzerda saqlab qo'yadi va serverga qachon ketishini belgilaydi. */
  private settle(key: string): void {
    const question = this.find(key);
    const job = this.jobs.get(key);
    if (!question || !job || question.status === 'recovery') return;
    if (!needsChoice(question) && this.isSaved(question)) {
      clearTimeout(job.timer);
      this.drafts.forget(storageKey(question));
      if (!job.running) this.patch(key, { status: question.id === null ? 'draft' : 'saved' });
      return;
    }
    this.keep(question);
    if (this.state.quizId === null) void this.beginQuietly();
    if (needsChoice(question) || job.running) return;
    clearTimeout(job.timer);
    if (Object.keys(problemsOf(question.fields)).length) {
      this.patch(key, { status: question.id === null ? 'draft' : 'invalid' });
      return;
    }
    this.patch(key, { status: 'waiting' });
    this.schedule(key, SAVE_DELAY);
  }

  private keep(question: Question): void {
    this.drafts.save({
      key: storageKey(question), id: question.id, version: question.version, fields: question.fields, at: new Date().toISOString(),
      ...question.id === null && { place: this.state.questions.findIndex(({ key }) => key === question.key), known: this.jobs.get(question.key)?.known },
    });
  }

  /** Ro'yxat o'zgardi: qoralamalar sahifa qayta ochilganda ham o'z o'rnida chiqsin. */
  private keepPlaces(): void {
    this.state.questions.filter(question => question.id === null && !isUntouched(question.fields)).forEach(question => this.keep(question));
  }

  /** Serverda aynan shu matn turibdi yoki saqlaydigan narsaning o'zi yo'q. */
  private isSaved(question: Question): boolean {
    const saved = this.jobs.get(question.key)?.saved;
    return saved ? sameInput(saved, toInput(question.fields)) : question.id === null && isUntouched(question.fields);
  }

  // ---- saqlash

  private schedule(key: string, delay: number): void {
    const job = this.jobs.get(key);
    if (!job || this.stopped) return;
    clearTimeout(job.timer);
    job.timer = setTimeout(() => void this.save(key), delay);
  }

  /** Bir vaqtda bitta so'rov. Shu paytda yozilgani so'rov tugagach alohida ketadi. */
  private save(key: string): Promise<void> {
    const job = this.jobs.get(key);
    if (!job) return Promise.resolve();
    clearTimeout(job.timer);
    job.running ??= this.attempt(key, job).finally(() => {
      job.running = null;
      const status = this.find(key)?.status;
      if (status === 'saved' || status === 'saving') this.settle(key);
    });
    return job.running;
  }

  private async attempt(key: string, job: Job): Promise<void> {
    const question = this.find(key);
    if (!question || !canSave(question) || this.isSaved(question)) return;
    const { fields, version, id } = question;
    const input = toInput(fields);
    this.patch(key, { status: 'saving' });
    try {
      const { task, saved } = id === null ? await this.enqueue(() => this.append(job, input))
        : { task: await this.api.update(id, version, input), saved: input };
      this.confirm(key, task, saved);
    } catch (error) {
      await this.failed(key, job, input, error);
    }
  }

  /**
   * Oldingi urinishning javobi yo'qolgan bo'lsa, savol ikki marta qo'shilib qolmasin.
   * @return savol va serverda turgan matni: shundan keyin yozilgani odatdagidek yangilanish bo'lib ketadi
   */
  private async append(job: Job, input: TaskInput): Promise<{ task: Task; saved: TaskInput }> {
    const sent = job.unconfirmed;
    if (sent) {
      const known = new Set(this.state.questions.map(question => question.id));
      const { tasks } = await this.api.load();
      const added = tasks.find(task => !known.has(task.id) && sameInput(toInput(fromTask(task)), sent));
      job.unconfirmed = null;
      if (added) return { task: added, saved: sent };
    }
    job.unconfirmed = input;
    const task = await this.api.create(input);
    job.unconfirmed = null;
    return { task, saved: input };
  }

  private confirm(key: string, task: Task, input: TaskInput): void {
    const question = this.find(key);
    const job = this.jobs.get(key);
    if (!question || !job) return;
    job.saved = input;
    job.failures = 0;
    this.drafts.forget(storageKey(question));
    if (question.id === null) this.serverOrder.push(task.id);
    this.patch(key, { id: task.id, version: task.version, status: 'saved', message: '' });
    this.set({ savedAt: new Date().toISOString() });
    // Server oxiriga qo'shgan, ro'yxatda esa savol o'rtada bo'lishi mumkin.
    this.scheduleOrder();
  }

  private async failed(key: string, job: Job, input: TaskInput, error: unknown): Promise<void> {
    if (hasCode(error, 'VERSION_CONFLICT')) return this.resolveConflict(key, job, input);
    const question = this.find(key);
    if (!question) return;
    if (hasCode(error, 'NOT_FOUND') && question.id !== null) return this.patch(key, { status: 'gone' });
    if (error instanceof ApiError && Object.keys(error.fields).length) {
      job.unconfirmed = null;
      return this.patch(key, { status: 'invalid', refused: serverProblems(error.fields, question.fields) });
    }
    if (!isTransient(error)) job.unconfirmed = null;
    this.patch(key, { status: 'failed', message: messageOf(error) });
    if (isTransient(error)) this.schedule(key, RETRIES[Math.min(job.failures++, RETRIES.length - 1)]!);
  }

  /** Versiya eskirgan. Sababi o'zimizning javobi yo'qolgan so'rovimiz bo'lsa, o'qituvchidan so'ralmaydi. */
  private async resolveConflict(key: string, job: Job, sent: TaskInput): Promise<void> {
    let theirs: Task | undefined;
    try {
      const id = this.find(key)?.id;
      theirs = (await this.api.load()).tasks.find(task => task.id === id);
    } catch (error) {
      return this.failed(key, job, sent, error);
    }
    if (!theirs) return this.patch(key, { status: 'gone' });
    const other = toInput(fromTask(theirs));
    if (sameInput(other, sent)) return this.confirm(key, theirs, sent);
    if (job.saved && sameInput(other, job.saved)) {
      this.patch(key, { version: theirs.version });
      return this.attempt(key, job);
    }
    this.patch(key, { status: 'conflict', theirs });
  }

  /** Kutib turgan hamma narsani hozir saqlaydi. @return hammasi (yoki shu savol) serverdami */
  async flush(only?: string): Promise<boolean> {
    const keys = only === undefined ? this.state.questions.map(question => question.key) : [only];
    if (this.state.quizId === null && this.hasUnsaved()) await this.beginQuietly();
    await Promise.all(keys.map(key => this.flushOne(key)));
    // Qo'shilgan savollar tartibni o'zgartirgan bo'lishi mumkin, shuning uchun oxirida.
    if (only === undefined && this.state.order !== 'saved') await this.syncOrder();
    return only === undefined ? !this.hasUnsaved() : this.find(only)?.status === 'saved';
  }

  private async flushOne(key: string): Promise<void> {
    // Yo'ldagi so'rov tugaguncha yozilgani ham ketsin: ko'pi bilan ikki so'rov.
    for (let i = 0; i < 3; i++) {
      const question = this.find(key);
      const running = this.jobs.get(key)?.running;
      if (!question || (!running && (this.isSaved(question) || !canSave(question)))) return;
      await (running ?? this.save(key));
      const status = this.find(key)?.status;
      if (status === 'failed' || status === 'invalid') return;
    }
  }

  readonly retry = (): void => {
    if (this.state.phase !== 'ready') return;
    if (this.state.beginFailed) void this.beginQuietly();
    this.state.questions.filter(question => question.status === 'failed').forEach(question => void this.save(question.key));
    if (this.state.order === 'failed') void this.syncOrder();
  };

  /** Hozir chiqib ketilsa serverga yetib bormaydigan narsa bormi. Tegilmagan bo'sh savol hisobga kirmaydi. */
  hasUnsaved(): boolean {
    return this.state.order !== 'saved'
      || this.state.questions.some(question => question.status !== 'recovery' && (needsChoice(question) || !this.isSaved(question)));
  }

  // ---- tanlovlar

  /** Boshqa oynadagi nusxa ochiladi, bu yerdagisi tashlab yuboriladi. */
  takeTheirs(key: string): void {
    const question = this.find(key);
    if (!question?.theirs) return;
    this.replace(question, question.theirs);
  }

  /** Bu yerdagi nusxa qoladi va boshqa oynadagisining ustiga yoziladi. */
  keepMine(key: string): void {
    const question = this.find(key);
    const job = this.jobs.get(key);
    if (!question?.theirs || !job) return;
    job.saved = toInput(fromTask(question.theirs));
    this.patch(key, { version: question.theirs.version, theirs: null, status: 'waiting' });
    this.settle(key);
    void this.save(key);
  }

  /** Boshqa oynada o'chirilgan savol yangi savol bo'lib qaytadi. */
  addAgain(key: string): void {
    const question = this.find(key);
    if (question?.status !== 'gone') return;
    this.drafts.forget(storageKey(question));
    this.serverOrder = this.serverOrder.filter(id => id !== question.id);
    this.jobs.set(key, newJob(null));
    const { questions } = this.state;
    this.set({ questions: [...questions.filter(other => other !== question), { ...question, id: null, version: 0, status: 'draft' }] });
    this.settle(key);
    void this.save(key);
  }

  /** Oldingi safar saqlanmay qolgan matn qaytariladi. Shu orada savol o'zgargan bo'lsa, o'qituvchi yana tanlaydi. */
  restore(key: string): void {
    const question = this.find(key);
    if (!question?.recovered || question.id === null) return;
    const { fields, version } = question.recovered;
    const changed = version !== question.version;
    this.patch(key, {
      fields, recovered: null, revision: question.revision + 1, status: changed ? 'conflict' : 'waiting',
      theirs: changed ? { ...toInput(question.fields), id: question.id, version: question.version, position: 0 } : null,
    });
    this.settle(key);
  }

  discardRecovered(key: string): void {
    const question = this.find(key);
    if (!question?.recovered) return;
    this.drafts.forget(storageKey(question));
    this.patch(key, { recovered: null, status: 'saved' });
  }

  // ---- butun o'yin

  /** Yangi o'yinni serverda yaratadi. Bir marta: parallel chaqiruvlar bitta so'rovni kutadi, xatodan keyin yana urinsa bo'ladi. */
  private begin(title = this.state.title, description = this.state.description): Promise<void> {
    if (this.state.quizId !== null || !this.api.begin) return Promise.resolve();
    this.beginning ??= this.api.begin(title, description).then(quiz => {
      this.drafts.moveTo(quiz.id);
      this.set({ quizId: quiz.id, beginFailed: false, title: quiz.title, description: quiz.description, savedAt: quiz.updatedAt });
    }, (error: unknown) => {
      this.set({ beginFailed: true, message: messageOf(error) });
      throw error;
    }).finally(() => { this.beginning = null; });
    return this.beginning;
  }

  /** Fonda: xato `beginFailed` da ko'rinadi, keyingi tahrirda yoki internet qaytganda yana uriniladi. */
  private readonly beginQuietly = () => this.begin().catch(() => undefined);

  /** O'yin nomi va tavsifi. Yangi o'yin shu nom bilan yaratiladi. */
  async describe(title: string, description: string): Promise<void> {
    await this.begin(title, description);
    if (this.state.title === title && this.state.description === description) return;
    const quiz = await this.enqueue(() => this.api.describe(title, description));
    this.set({ title: quiz.title, description: quiz.description, savedAt: quiz.updatedAt });
  }

  /** Navbatdagi oldingi ish xato bilan tugasa ham keyingisi bajariladi. Yangi o'yin avval yaratiladi. */
  private enqueue<T>(work: () => Promise<T>): Promise<T> {
    const next = this.queue.then(() => this.begin()).then(work);
    this.queue = next.catch(() => undefined);
    return next;
  }

  async importTasks(libraryIds: string[]): Promise<void> {
    const tasks = await this.enqueue(() => this.api.importTasks(libraryIds));
    this.serverOrder.push(...tasks.map(task => task.id));
    // Yangi o'yindagi tegilmagan bo'sh savol tayyorlari oldida osilib turmasin.
    const written = this.state.questions.filter(question => question.id !== null || !isUntouched(question.fields));
    this.set({ savedAt: new Date().toISOString(), questions: [...written, ...tasks.map(task => this.adopt(task))] });
    this.keepPlaces();
  }

  async remove(key: string): Promise<void> {
    const job = this.jobs.get(key);
    clearTimeout(job?.timer);
    await job?.running;
    const question = this.find(key);
    if (!question) return;
    const { id } = question;
    if (id !== null && question.status !== 'gone') {
      try {
        await this.enqueue(() => this.api.remove(id));
      } catch (error) {
        if (!hasCode(error, 'NOT_FOUND')) {
          this.settle(key);
          throw error;
        }
      }
    }
    clearTimeout(job?.timer);
    this.drafts.forget(storageKey(question));
    this.jobs.delete(key);
    this.serverOrder = this.serverOrder.filter(other => other !== id);
    this.set({ questions: this.state.questions.filter(other => other.key !== key) });
    this.keepPlaces();
  }

  move(key: string, to: number): void {
    const { questions } = this.state;
    const from = questions.findIndex(question => question.key === key);
    const target = Math.min(Math.max(to, 0), questions.length - 1);
    const question = questions[from];
    if (!question || from === target) return;
    this.set({ questions: questions.toSpliced(from, 1).toSpliced(target, 0, question) });
    this.keepPlaces();
    this.scheduleOrder();
  }

  /** Serverdagi tartib boshqacha bo'lsa, birozdan keyin yuboriladi. Faqat qoralama surilgan bo'lsa so'rov kerak emas. */
  private scheduleOrder(): void {
    if (this.wantedOrder().join() === this.serverOrder.join()) return;
    this.set({ order: 'saving' });
    clearTimeout(this.orderTimer);
    if (!this.stopped) this.orderTimer = setTimeout(() => void this.syncOrder(), ORDER_DELAY);
  }

  private syncOrder(): Promise<void> {
    clearTimeout(this.orderTimer);
    return this.enqueue(async () => {
      // Ro'yxat navbat kelganda olinadi: undan oldingi qo'shish va o'chirishlar hisobga kiradi.
      const ids = this.wantedOrder();
      try {
        if (ids.join() !== this.serverOrder.join()) {
          await this.api.reorder(ids);
          this.serverOrder = ids;
          this.set({ savedAt: new Date().toISOString() });
        }
        this.set({ order: this.wantedOrder().join() === this.serverOrder.join() ? 'saved' : 'saving' });
      } catch (error) {
        if (isTransient(error) && !this.stopped) this.orderTimer = setTimeout(() => void this.syncOrder(), RETRIES[1]);
        // 400: boshqa oynada savol qo'shilgan yoki o'chirilgan. Sahifa yangilanganda serverdagi tartib ko'rinadi.
        this.set({ order: 'failed', message: isTransient(error) ? messageOf(error) : "Savollar boshqa oynada o'zgargan. Sahifani yangilang." });
      }
    });
  }

  private wantedOrder(): string[] {
    return this.state.questions.flatMap(question => question.id !== null && question.status !== 'gone' ? [question.id] : []);
  }

  /** O'yin o'chirildi: brauzerda qolgan qoralamalar ham kerak emas. */
  discardAll(): void {
    this.stop();
    this.drafts.all().forEach(draft => this.drafts.forget(draft.key));
    this.jobs.clear();
    this.set({ questions: [], order: 'saved' });
  }

  /** Shu yerda yaratilgan, lekin ichida hech narsa qolmagan o'yin: chiqib ketilganda o'chiriladi. */
  isAbandoned(): boolean {
    const { quizId, title, description, questions } = this.state;
    return this.api.begin !== undefined && quizId !== null && title === DEFAULT_TITLE && !description
      && questions.every(question => question.id === null && isUntouched(question.fields));
  }

  /** O'ynab bo'lmaydigan savollar va aniq sabablari. */
  incomplete(): { question: Question; index: number; reasons: string[] }[] {
    return this.state.questions.map((question, index) => ({ question, index, reasons: blockersOf(question) })).filter(({ reasons }) => reasons.length > 0);
  }

  // ---- yechimni tekshirish

  /** Avval saqlaydi, keyin tekshiradi: server faqat saqlangan savolni biladi. */
  async check(key: string): Promise<void> {
    if (this.state.questions.some(question => question.check.state === 'running')) return;
    this.patch(key, { check: { state: 'running' } });
    const saved = await this.flush(key);
    const question = this.find(key);
    if (!question) return;
    if (!saved || question.id === null) {
      const message = question.status === 'failed' ? question.message : "Savol saqlanmagani uchun tekshirilmadi. Avval uni to'g'rilang.";
      return this.patch(key, { check: { state: 'failed', message } });
    }
    const input = toInput(question.fields);
    try {
      const result = await this.api.check(question.id);
      this.patch(key, { check: { state: 'done', input, result } });
    } catch (error) {
      const wait = error instanceof ApiError && error.retryAfter > 0 ? ` ${error.retryAfter} soniyadan keyin urinib ko'ring.` : '';
      this.patch(key, { check: { state: 'failed', message: messageOf(error) + wait } });
    }
  }

  // ---- ichki

  private find(key: string): Question | undefined {
    return this.state.questions.find(question => question.key === key);
  }

  private create(fields: Fields, known?: string[]): Question {
    const key = `yangi-${crypto.randomUUID()}`;
    this.jobs.set(key, newJob(null, known));
    return { ...BLANK, key, fields, status: 'draft' };
  }

  private adopt(task: Task): Question {
    const fields = fromTask(task);
    this.jobs.set(task.id, newJob(toInput(fields)));
    return { ...BLANK, key: task.id, id: task.id, version: task.version, fields };
  }

  private replace(question: Question, task: Task): void {
    const fields = fromTask(task);
    this.drafts.forget(storageKey(question));
    this.jobs.set(question.key, newJob(toInput(fields)));
    this.patch(question.key, { fields, version: task.version, theirs: null, status: 'saved', revision: question.revision + 1 });
  }

  private patch(key: string, change: Partial<Question>): void {
    this.set({ questions: this.state.questions.map(question => question.key === key ? { ...question, ...change } : question) });
  }

  private set(change: Partial<EditorState>): void {
    this.state = { ...this.state, ...change };
    this.listeners.forEach(listener => listener());
  }
}

const BLANK = {
  id: null, version: 0, revision: 0, status: 'saved', message: '', refused: {}, theirs: null, recovered: null, check: { state: 'idle' },
} as const satisfies Partial<Question>;

const newJob = (saved: TaskInput | null, known?: string[]): Job =>
  ({ timer: undefined, running: null, saved, failures: 0, unconfirmed: null, known });

const storageKey = (question: Question) => question.id ?? question.key;

/** Boshqa oynada o'zgargan yoki o'chgan: o'qituvchi tanlamaguncha hech narsa yuborilmaydi. */
const needsChoice = ({ status }: Question) => status === 'conflict' || status === 'gone';

const STATUS_REASONS: Partial<Record<Status, string>> = {
  conflict: "Boshqa oynada o'zgartirilgan: qaysi nusxa qolishini tanlang", gone: "Boshqa oynada o'chirilgan: qaytarib qo'shing yoki o'chiring",
  recovery: "Saqlanmay qolgan o'zgarish bor: tiklang yoki tashlab yuboring",
};

function blockersOf(question: Question): string[] {
  const reason = STATUS_REASONS[question.status];
  if (reason) return [reason];
  const reasons = reasonsOf(question.fields, question.refused);
  return reasons.length || question.status !== 'failed' ? reasons : [`Saqlanmadi. ${question.message}`];
}

/** Yuborsa bo'ladi: tanlov kutilmayapti va server qabul qiladi. */
const canSave = (question: Question) =>
  !needsChoice(question) && question.status !== 'recovery' && !Object.keys(problemsOf(question.fields)).length;

/** Natija hozirgi matnga tegishli emas: tekshiruvdan keyin savol o'zgargan. */
export const isOutdated = (question: Question): boolean => question.check.state === 'done'
  && (question.check.result.taskVersion !== question.version || !sameInput(question.check.input, toInput(question.fields)));
