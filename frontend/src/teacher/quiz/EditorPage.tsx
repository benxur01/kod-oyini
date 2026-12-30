import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { useBlocker, useNavigate, useParams } from 'react-router';
import { ApiError, messageOf } from '../../api/http';
import { timeText } from '../../lib/format';
import { storage } from '../../lib/storage';
import { Button, IconButton, Input } from '../../ui/controls';
import { EmptyState, Notice, Page, Skeleton, Toast } from '../../ui/display';
import { Icon, Spinner } from '../../ui/Icon';
import { Modal } from '../../ui/Modal';
import { useOnline, useSurface } from '../../ui/surface';
import { tasksApi, teacherApi } from '../api';
import { TaskPicker } from '../TaskPicker';
import { draftsOf } from './drafts';
import { isUntouched, MAX_TASKS } from './fields';
import { QuestionForm } from './QuestionForm';
import { nameOf, QuestionList } from './QuestionList';
import { QuizEditor, type EditorState, type Question } from './store';

export function EditorRoute() {
  const { quizId = '' } = useParams();
  return <EditorPage key={quizId} quizId={quizId} />;
}

type Dialog = 'rename' | 'import' | 'deleteQuiz' | 'start' | { question: Question } | null;

function EditorPage({ quizId }: { quizId: string }) {
  useSurface('ish', 'calm');
  const navigate = useNavigate();
  const queries = useQueryClient();
  const [editor] = useState(() => new QuizEditor(tasksApi(quizId), draftsOf(storage, quizId)));
  const state = useSyncExternalStore(editor.subscribe, editor.getState);
  const [selected, setSelected] = useState<string | null>(null);
  const [dialog, setDialog] = useState<Dialog>(null);

  useEffect(() => {
    editor.start();
    return () => {
      editor.stop();
      void queries.invalidateQueries({ queryKey: ['quizzes'] });
    };
  }, [editor, queries]);
  const leaving = useLeaveGuard(editor);
  // Tor ekranda maydonlar ro'yxatning tagida: savol tanlangani ko'rinsin.
  useEffect(() => {
    if (selected !== null && matchMedia('(max-width: 1023px)').matches) document.querySelector('.edform')?.scrollIntoView();
  }, [selected]);

  const start = useMutation({
    mutationFn: () => teacherApi.createGame(quizId),
    onSuccess: game => {
      leaving.allow();
      void navigate(`/oqituvchi/oyin/${game.id}`);
    },
  });
  const askToStart = async () => {
    if (await editor.flush()) start.mutate();
    else setDialog('start');
  };

  const { questions, title } = state;
  // Avval e'tibor kerak bo'lgan savol ochiladi, bo'lmasa birinchisi.
  const current = questions.find(question => question.key === selected)
    ?? questions.find(question => question.status === 'recovery' || question.status === 'gone') ?? questions[0];
  const index = current ? questions.indexOf(current) : -1;
  const saved = questions.filter(question => question.id !== null).length;
  const close = () => setDialog(null);
  const add = () => setSelected(editor.add());

  if (state.phase === 'missing' || state.phase === 'failed') {
    const missing = state.phase === 'missing';
    return (
      <Page><main className="wrap">
        <EmptyState icon={missing ? 'search' : 'warn'} error title={missing ? "O'yin topilmadi" : "O'yin ochilmadi"}
          text={missing ? "Bu o'yin o'chirilgan yoki boshqa hisobga tegishli." : state.message}>
          {!missing && <Button kind="primary" icon="refresh" network onClick={() => void editor.open()}>Qayta urinish</Button>}
          <Button icon="left" onClick={() => void navigate('/oqituvchi')}>O'yinlarim</Button>
        </EmptyState>
      </main></Page>
    );
  }
  const loading = state.phase === 'loading';
  return (
    <Page banner="Internet uzildi. Yozganlaringiz shu brauzerda saqlanadi">
      <div className="edbar"><div className="edbar__in">
        <Button kind="link" icon="left" onClick={() => void navigate('/oqituvchi')}>O'yinlarim</Button>
        <div className="edbar__title">
          <h1 className="h2 edbar__name">{loading ? "O'yin" : title}</h1>
          {!loading && <IconButton icon="pencil" label="O'yin nomini o'zgartirish" network onClick={() => setDialog('rename')} />}
        </div>
        <div className="edbar__save"><SaveState state={state} onRetry={editor.retry} /></div>
        <Button icon="play" network busy={start.isPending} disabled={!saved} onClick={() => void askToStart()}>Boshlash</Button>
      </div></div>
      {loading ? <Loading /> : (
        <main className={`wrap ed ${current ? '' : 'ed--bosh'}`}>
          {start.isError && <div className="ed__wide"><Toast tone="bad">{messageOf(start.error)}</Toast></div>}
          <QuestionList editor={editor} questions={questions} current={current?.key ?? null} full={questions.length >= MAX_TASKS}
            onSelect={setSelected} onAdd={add} onImport={() => setDialog('import')} onDeleteQuiz={() => setDialog('deleteQuiz')} />
          {current ? (
            <QuestionForm key={`${current.key}:${current.revision}`} editor={editor} question={current} index={index} movable={saved}
              occupied={questions.some(question => question.check.state === 'running')}
              onDelete={() => current.id === null && isUntouched(current.fields) ? void editor.remove(current.key) : setDialog({ question: current })} />
          ) : (
            <div className="card empty--card">
              <EmptyState icon="pencil" title="Hali savol yo'q" text="Yangi savol yozing yoki tayyor 50 ta topshiriqdan qo'shing.">
                <Button kind="primary" icon="plus" onClick={add}>Birinchi savolni qo'shish</Button>
                <Button network onClick={() => setDialog('import')}>Tayyor topshiriqlar</Button>
              </EmptyState>
            </div>
          )}
        </main>
      )}
      {dialog === 'rename' && <RenameDialog quizId={quizId} title={title} editor={editor} onClose={close} />}
      {dialog === 'import' && <ImportDialog editor={editor} room={MAX_TASKS - questions.length} onClose={close} />}
      {dialog === 'deleteQuiz' && (
        <DeleteDialog title="O'yin o'chirilsinmi?" text="Hamma savollari ham o'chadi, buni qaytarib bo'lmaydi. O'tgan o'yinlarning hisobotlari qoladi."
          remove={async () => {
            await teacherApi.deleteQuiz(quizId);
            editor.discardAll();
            leaving.allow();
            await navigate('/oqituvchi');
          }} onClose={close} />
      )}
      {typeof dialog === 'object' && dialog && (
        <DeleteDialog title={`"${nameOf(dialog.question)}" o'chirilsinmi?`} text="Savol testlari va yechimi bilan birga o'chadi. Buni qaytarib bo'lmaydi."
          local={dialog.question.id === null} remove={async () => {
            const next = questions[index + 1] ?? questions[index - 1];
            await editor.remove(dialog.question.key);
            setSelected(next?.key ?? null);
          }} onClose={close} />
      )}
      {dialog === 'start' && (
        <Modal title="Saqlanmagan savol bor" text={`${unsavedText(questions)} O'yinga faqat saqlangan savollar kiradi.`} onClose={close}>
          <div className="modal__acts">
            <Button network onClick={() => { close(); start.mutate(); }}>Baribir boshlash</Button><Button onClick={close}>Muharrirga qaytish</Button>
          </div>
        </Modal>
      )}
      {leaving.asking && (
        <Modal title="Saqlanmagan o'zgarish bor" onClose={leaving.stay}
          text={`${unsavedText(questions)} Chiqsangiz, yozganlaringiz faqat shu brauzerda qoladi va o'yinni qayta ochganingizda taklif qilinadi.`}>
          <div className="modal__acts">
            <Button onClick={leaving.leave}>Baribir chiqish</Button><Button onClick={leaving.stay}>Qolish</Button>
          </div>
        </Modal>
      )}
    </Page>
  );
}

const unsaved = (question: Question) => question.status !== 'saved' && question.status !== 'recovery' && !(question.id === null && isUntouched(question.fields));

function unsavedText(questions: readonly Question[]): string {
  const numbers = questions.flatMap((question, i) => unsaved(question) ? [i + 1] : []);
  return numbers.length ? `${numbers.join(', ')}-savol saqlanmagan.` : 'Savollar tartibi saqlanmagan.';
}

/**
 * Chiqishdan oldin kutib turgan tahrirlar saqlanadi. Saqlab bo'lmasa so'raladi: ilova ichida oyna bilan, tab
 * yopilayotganda brauzerning o'z ogohlantirishi bilan.
 */
function useLeaveGuard(editor: QuizEditor) {
  const allowed = useRef(false);
  const [asking, setAsking] = useState(false);
  const blocker = useBlocker(({ currentLocation, nextLocation }) =>
    !allowed.current && currentLocation.pathname !== nextLocation.pathname && editor.hasUnsaved());
  const pending = useRef(blocker);
  useEffect(() => { pending.current = blocker; });

  useEffect(() => {
    if (blocker.state !== 'blocked') return;
    let active = true;
    void editor.flush().then(done => {
      if (!active) return;
      if (done) pending.current.proceed?.();
      else setAsking(true);
    });
    return () => { active = false; };
  }, [blocker.state, editor]);

  useEffect(() => {
    const onUnload = (event: BeforeUnloadEvent) => { if (editor.hasUnsaved()) event.preventDefault(); };
    // Boshqa oynaga o'tilganda kutib o'tirmaymiz.
    const onHide = () => { if (document.visibilityState === 'hidden') void editor.flush(); };
    window.addEventListener('beforeunload', onUnload);
    document.addEventListener('visibilitychange', onHide);
    return () => {
      window.removeEventListener('beforeunload', onUnload);
      document.removeEventListener('visibilitychange', onHide);
    };
  }, [editor]);

  return {
    asking,
    allow: () => { allowed.current = true; },
    leave: () => { setAsking(false); blocker.proceed?.(); },
    stay: () => { setAsking(false); blocker.reset?.(); },
  };
}

/** Butun o'yin bo'yicha bitta holat: avval o'qituvchidan nimadir kutayotgani, keyin yo'ldagisi. */
function SaveState({ state, onRetry }: { state: EditorState; onRetry(): void }) {
  const online = useOnline();
  const { questions, order, phase, savedAt, message } = state;
  if (phase === 'loading') return <span className="save" role="status"><Spinner /><span>Ochilmoqda</span></span>;
  const first = (...statuses: Question['status'][]) => {
    const index = questions.findIndex(question => statuses.includes(question.status));
    return index < 0 ? null : index + 1;
  };
  const choice = first('conflict', 'gone', 'recovery');
  const invalid = first('invalid');
  const draft = questions.findIndex(question => question.status === 'draft' && !isUntouched(question.fields)) + 1;
  const failed = first('failed') !== null || order === 'failed';
  if (failed && !online) return <span className="save" role="status"><Icon name="offline" /><span>Internet kelganda saqlanadi</span></span>;
  if (failed) {
    return (
      <>
        <span className="save save--bad" role="alert"><Icon name="alert" /><span>{order === 'failed' && message ? `Saqlanmadi. ${message}` : 'Saqlanmadi'}</span></span>
        <Button kind="link" onClick={onRetry}>Qayta saqlash</Button>
      </>
    );
  }
  if (choice) return <span className="save save--bad" role="alert"><Icon name="alert" /><span>{choice}-savolda tanlov kerak</span></span>;
  if (invalid) return <span className="save save--bad" role="alert"><Icon name="alert" /><span>Saqlanmadi: {invalid}-savolni to'g'rilang</span></span>;
  if (first('waiting', 'saving') || order === 'saving') return <span className="save" role="status"><Spinner /><span>Saqlanmoqda</span></span>;
  if (draft) return <span className="save" role="status"><Icon name="pencil" /><span>{draft}-savol qoralama</span></span>;
  return <span className="save" role="status"><Icon name="check" /><span>Saqlandi {timeText(savedAt)}</span></span>;
}

function RenameDialog({ quizId, title, editor, onClose }: { quizId: string; title: string; editor: QuizEditor; onClose(): void }) {
  const [name, setName] = useState(title);
  const rename = useMutation({
    mutationFn: () => teacherApi.renameQuiz(quizId, name.trim()),
    onSuccess: quiz => { editor.renamed(quiz); onClose(); },
  });
  const error = rename.error instanceof ApiError ? rename.error.fields['title'] : undefined;
  return (
    <Modal title="O'yin nomi" onClose={onClose}>
      <form className="stack" noValidate onSubmit={event => {
        event.preventDefault();
        if (name.trim() && !rename.isPending) rename.mutate();
      }}>
        <Input id="oyin-nomi" label="Nomi" maxLength={80} autoComplete="off" value={name} error={error} onChange={event => setName(event.target.value)} />
        {rename.isError && !error && <Notice tone="bad">{messageOf(rename.error)}</Notice>}
        <div className="modal__acts">
          <Button type="submit" kind="primary" network busy={rename.isPending} disabled={!name.trim()}>Saqlash</Button><Button onClick={onClose}>Bekor qilish</Button>
        </div>
      </form>
    </Modal>
  );
}

function ImportDialog({ editor, room, onClose }: { editor: QuizEditor; room: number; onClose(): void }) {
  const [chosen, setChosen] = useState<string[]>([]);
  const add = useMutation({ mutationFn: () => editor.importTasks(chosen), onSuccess: onClose });
  const tooMany = chosen.length > room;
  return (
    <Modal title="Tayyor topshiriq qo'shish" wide onClose={onClose}>
      <form className="modal__form modal__form--picker" noValidate onSubmit={event => {
        event.preventDefault();
        if (chosen.length && !tooMany && !add.isPending) add.mutate();
      }}>
        <TaskPicker chosen={chosen} onChange={setChosen} />
        {add.isError || tooMany ? <Notice tone="bad">{tooMany ? `O'yinda ko'pi bilan ${MAX_TASKS} ta savol bo'ladi, yana ${room} ta joy bor.` : messageOf(add.error)}</Notice>
          : <p className="strong" role="status">{chosen.length ? `${chosen.length} ta savol tanlandi` : 'Savollar ro\'yxat oxiriga qo\'shiladi, keyin tahrirlasa bo\'ladi.'}</p>}
        <div className="modal__acts">
          <Button type="submit" kind="primary" network busy={add.isPending} disabled={!chosen.length || tooMany}>{add.isPending ? "Qo'shilmoqda" : "Qo'shish"}</Button>
          <Button onClick={onClose}>Bekor qilish</Button>
        </div>
      </form>
    </Modal>
  );
}

function DeleteDialog({ title, text, local = false, remove, onClose }:
  { title: string; text: string; /** Serverda yo'q: internetsiz ham o'chadi */ local?: boolean; remove(): Promise<void>; onClose(): void }) {
  const work = useMutation({ mutationFn: remove, onSuccess: onClose });
  return (
    <Modal title={title} text={text} onClose={onClose}>
      {work.isError && <Notice tone="bad">{messageOf(work.error)}</Notice>}
      <div className="modal__acts">
        <Button kind="danger" network={!local} busy={work.isPending} onClick={() => work.mutate()}>O'chirish</Button><Button onClick={onClose}>Qoldirish</Button>
      </div>
    </Modal>
  );
}

function Loading() {
  const field = (height: string) => <><Skeleton width="30%" height="1.25rem" /><Skeleton width="100%" height={height} /></>;
  return (
    <main className="wrap ed" aria-busy="true">
      <div className="qlist card">{Array.from({ length: 7 }, (_, i) => <Skeleton key={i} width="100%" height="2.75rem" />)}</div>
      <div className="card edform">{field('3rem')}{field('6rem')}{field('9rem')}{field('9rem')}</div>
      <div className="edside"><div className="card stack"><Skeleton width="60%" height="1.25rem" /><Skeleton width="100%" height="3rem" /></div></div>
    </main>
  );
}
