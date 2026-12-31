import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { useBlocker, useLocation, useNavigate, useParams } from 'react-router';
import { messageOf } from '../../api/http';
import type { TaskType } from '../../api/types';
import { timeText } from '../../lib/format';
import { storage } from '../../lib/storage';
import { Button } from '../../ui/controls';
import { EmptyState, Logo, Page, Skeleton, Toast } from '../../ui/display';
import { Icon, Spinner } from '../../ui/Icon';
import { Modal } from '../../ui/Modal';
import { useOnline, useSurface } from '../../ui/surface';
import { newQuizApi, tasksApi, teacherApi } from '../api';
import { DeleteDialog } from '../DeleteDialog';
import { useOpenRoom } from '../rooms';
import { AddPanel } from './AddPanel';
import { IncompleteDialog, ReadyDialog, SettingsDialog } from './dialogs';
import { draftsOf } from './drafts';
import { isUntouched, MAX_TASKS } from './fields';
import { Preview } from './Preview';
import { Properties } from './Properties';
import { QuestionForm } from './QuestionForm';
import { nameOf, SlideList } from './SlideList';
import { QuizEditor, type EditorState, type Question } from './store';

/** Hali serverda yo'q o'yinning manzili: birinchi yozuvdan keyin o'rniga haqiqiy id qo'yiladi. */
const NEW = 'yangi';
const editorPath = (quizId: string) => `/oqituvchi/muharrir/${quizId}`;

/** Yangi o'yin yaratilib, manzil almashganda ham sahifa o'sha-o'sha: yozilayotgan maydon qayta yasalmaydi. */
const sessionOf = ({ state }: { state: unknown }): string | undefined =>
  typeof state === 'object' && state !== null && 'muharrir' in state ? String(state.muharrir) : undefined;

export function EditorRoute() {
  const { quizId = '' } = useParams();
  const session = sessionOf(useLocation()) ?? quizId;
  return <EditorPage key={session} quizId={quizId} session={session} />;
}

type Dialog = 'settings' | 'name' | 'deleteQuiz' | 'incomplete' | 'ready' | 'preview' | { question: Question } | { addAt: number } | null;

function EditorPage({ quizId, session }: { quizId: string; session: string }) {
  useSurface('ish', 'calm');
  const navigate = useNavigate();
  const queries = useQueryClient();
  const [editor] = useState(() => new QuizEditor(quizId === NEW ? newQuizApi() : tasksApi(quizId), draftsOf(storage, quizId)));
  const state = useSyncExternalStore(editor.subscribe, editor.getState);
  const [selected, setSelected] = useState<string | null>(null);
  const [dialog, setDialog] = useState<Dialog>(null);
  const [saving, setSaving] = useState(false);
  const [failure, setFailure] = useState('');

  useEffect(() => {
    editor.start();
    return () => {
      editor.stop();
      const { quizId: id } = editor.getState();
      const left = editor.isAbandoned() && id !== null ? teacherApi.deleteQuiz(id).catch(() => undefined) : Promise.resolve();
      void left.then(() => Promise.all([['quizzes'], ['quiz']].map(queryKey => queries.invalidateQueries({ queryKey }))));
    };
  }, [editor, queries]);
  const leaving = useLeaveGuard(editor, session);
  const created = state.quizId;
  // Chiqish hal bo'lguncha manzil almashmaydi: har qanday o'tish to'xtatilgan chiqishni bekor qilib yuboradi.
  const settled = !leaving.pending;
  useEffect(() => {
    if (quizId === NEW && created !== null && settled) void navigate(editorPath(created), { replace: true, state: { muharrir: session } });
  }, [quizId, created, settled, session, navigate]);
  // Tor ekranda maydonlar ro'yxatning tagida: savol tanlangani ko'rinsin.
  useEffect(() => {
    if (selected !== null && matchMedia('(max-width: 1023px)').matches) document.querySelector('.edform')?.scrollIntoView();
  }, [selected]);

  const start = useOpenRoom(leaving.allow);

  const { questions, title } = state;
  // Avval e'tibor kerak bo'lgan savol ochiladi, bo'lmasa birinchisi.
  const current = questions.find(question => question.key === selected)
    ?? questions.find(question => question.status === 'recovery' || question.status === 'gone') ?? questions[0];
  const index = current ? questions.indexOf(current) : -1;
  const full = questions.length >= MAX_TASKS;
  const close = () => setDialog(null);
  const library = () => void navigate('/oqituvchi');
  const leave = () => {
    leaving.allow();
    library();
  };
  const select = (key: string | null) => { if (key !== null) setSelected(key); };
  const add = (type: TaskType) => {
    close();
    select(editor.add(type));
  };
  const remove = async (question: Question) => {
    const at = questions.indexOf(question);
    const next = questions[at + 1] ?? questions[at - 1];
    await editor.remove(question.key);
    if (question.key === current?.key) setSelected(next?.key ?? null);
  };
  const askToDelete = (question: Question) => question.id === null && isUntouched(question.fields) ? void remove(question) : setDialog({ question });

  const save = async () => {
    setSaving(true);
    setFailure('');
    const done = await editor.flush();
    setSaving(false);
    if (!editor.getState().questions.length || editor.incomplete().length) return setDialog('incomplete');
    if (!done) return setFailure(editor.getState().message || "O'yin saqlanmadi. Internetni tekshirib, qayta urining.");
    setDialog('ready');
  };

  if (state.phase === 'missing' || state.phase === 'failed') {
    const missing = state.phase === 'missing';
    return (
      <Page><header className="edtop"><Logo /></header><main className="wrap">
        <EmptyState icon={missing ? 'search' : 'warn'} error title={missing ? "O'yin topilmadi" : "O'yin ochilmadi"}
          text={missing ? "Bu o'yin o'chirilgan yoki boshqa hisobga tegishli." : state.message}>
          {!missing && <Button kind="primary" icon="refresh" network onClick={() => void editor.open()}>Qayta urinish</Button>}
          <Button icon="left" onClick={library}>O'yinlarim</Button>
        </EmptyState>
      </main></Page>
    );
  }
  const loading = state.phase === 'loading';
  return (
    <Page className="edpage" banner="Internet uzildi. Yozganlaringiz shu brauzerda saqlanadi">
      <header className="edtop">
        <Logo />
        <div className="edtop__nom">
          <h1 className="edtop__title">{loading ? "O'yin" : title}</h1>
          <Button icon="gear" disabled={loading} onClick={() => setDialog('settings')}>Sozlamalar</Button>
        </div>
        <div className="edtop__holat"><SaveState state={state} onRetry={editor.retry} /></div>
        <div className="edtop__acts">
          <Button icon="eye" disabled={!current} onClick={() => setDialog('preview')}>Ko'rish</Button>
          <Button onClick={library}>Yopish</Button>
          <Button kind="primary" busy={saving} disabled={loading} onClick={() => void save()}>Saqlash</Button>
        </div>
      </header>
      {loading ? <Loading /> : (
        <main className="ed">
          <SlideList editor={editor} questions={questions} current={current?.key ?? null} full={full}
            onSelect={setSelected} onAdd={addAt => setDialog({ addAt })} onDuplicate={question => select(editor.duplicate(question.key))} onDelete={askToDelete} />
          <div className="ed__orta">
            {failure && <Toast tone="bad">{failure}</Toast>}
            {current ? <QuestionForm key={`${current.key}:${current.revision}`} editor={editor} question={current} index={index} /> : (
              <EmptyState icon="pencil" title="Hali savol yo'q" text="Birinchi savolni qo'shing yoki tayyor topshiriqlardan tanlang.">
                <Button kind="primary" icon="plus" onClick={() => setDialog({ addAt: 0 })}>Savol qo'shish</Button>
              </EmptyState>
            )}
          </div>
          {current && (
            <Properties key={current.key} editor={editor} question={current} index={index} count={questions.length} full={full}
              occupied={questions.some(question => question.check.state === 'running')}
              onDuplicate={() => select(editor.duplicate(current.key))} onDelete={() => askToDelete(current)} />
          )}
        </main>
      )}
      {(dialog === 'settings' || dialog === 'name') && (
        <SettingsDialog editor={editor} state={state} onSaved={() => setDialog(dialog === 'name' ? 'ready' : null)} onDelete={() => setDialog('deleteQuiz')}
          onClose={() => setDialog(dialog === 'name' ? 'ready' : null)} />
      )}
      
      {dialog === 'preview' && <Preview questions={questions} initial={index} onClose={close} />}
      {dialog === 'incomplete' && (
        <IncompleteDialog issues={editor.incomplete()} total={questions.length} onLeave={leave} onClose={close}
          onFix={question => { close(); setSelected(question.key); }} />
      )}
      {dialog === 'ready' && (
        <ReadyDialog state={state} starting={start.isPending} error={start.isError ? messageOf(start.error) : ''} onStart={() => start.mutate({ quizId: created ?? '' })}
          onTry={() => setDialog('preview')} onRename={() => setDialog('name')} onDone={leave} onClose={close} />
      )}
      {dialog === 'deleteQuiz' && (
        <DeleteDialog title="O'yin o'chirilsinmi?" text="Hamma savollari ham o'chadi, buni qaytarib bo'lmaydi. O'tgan o'yinlarning hisobotlari qoladi."
          remove={async () => {
            if (created !== null) await teacherApi.deleteQuiz(created);
            editor.discardAll();
            leaving.allow();
            await navigate('/oqituvchi');
          }} onClose={close} />
      )}
      {typeof dialog === 'object' && dialog && 'addAt' in dialog && (
        <AddPanel editor={editor} room={MAX_TASKS - questions.length} top={dialog.addAt} onAdd={add} onClose={close} />
      )}
      {typeof dialog === 'object' && dialog && 'question' in dialog && (
        <DeleteDialog title={`"${nameOf(dialog.question)}" o'chirilsinmi?`} text="Savol javoblari, testlari va yechimi bilan birga o'chadi. Buni qaytarib bo'lmaydi."
          local={dialog.question.id === null} remove={() => remove(dialog.question)} onClose={close} />
      )}
      {leaving.asking && (
        <Modal title="Tugallanmagan savol bor" onClose={leaving.stay}
          text={`${unsavedText(questions)} Chiqsangiz, yozganlaringiz faqat shu brauzerda qoladi va o'yinni qayta ochganingizda joyida turadi.`}>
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
function useLeaveGuard(editor: QuizEditor, session: string) {
  const allowed = useRef(false);
  const [asking, setAsking] = useState(false);
  const blocker = useBlocker(({ currentLocation, nextLocation }) =>
    !allowed.current && sessionOf(nextLocation) !== session && currentLocation.pathname !== nextLocation.pathname && editor.hasUnsaved());
  /** Saqlash natijasini kutayotgan urinish. O'qituvchi javob bersa yoki yangisi boshlansa, eskisining natijasi hisobga olinmaydi. */
  const attempt = useRef<typeof blocker | null>(null);

  // Holat nomiga emas, urinishning o'ziga qaraladi: "Qolish" va keyingi chiqish bitta chizishga tushsa, holat 'blocked' ligicha ko'rinadi.
  useEffect(() => {
    if (blocker.state !== 'blocked') return;
    attempt.current = blocker;
    void editor.flush().then(done => {
      if (attempt.current !== blocker) return;
      if (done) blocker.proceed();
      else setAsking(true);
    });
    return () => { attempt.current = null; };
  }, [blocker, editor]);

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

  const answer = () => {
    attempt.current = null;
    setAsking(false);
  };
  return {
    asking,
    pending: blocker.state !== 'unblocked',
    allow: () => { allowed.current = true; },
    leave: () => { answer(); blocker.proceed?.(); },
    stay: () => { answer(); blocker.reset?.(); },
  };
}

/** Butun o'yin bo'yicha bitta holat: avval o'qituvchidan nimadir kutayotgani, keyin yo'ldagisi. */
function SaveState({ state, onRetry }: { state: EditorState; onRetry(): void }) {
  const online = useOnline();
  const { questions, order, phase, savedAt, message, beginFailed, quizId } = state;
  if (phase === 'loading') return <span className="save" role="status"><Spinner /><span>Ochilmoqda</span></span>;
  const first = (...statuses: Question['status'][]) => {
    const index = questions.findIndex(question => statuses.includes(question.status));
    return index < 0 ? null : index + 1;
  };
  const choice = first('conflict', 'gone', 'recovery');
  const invalid = first('invalid');
  const draft = questions.findIndex(question => question.status === 'draft' && !isUntouched(question.fields)) + 1;
  const failed = first('failed') !== null || order === 'failed' || beginFailed;
  if (failed && !online) return <span className="save" role="status"><Icon name="offline" /><span>Internet kelganda saqlanadi</span></span>;
  if (failed) {
    return (
      <>
        <span className="save save--bad" role="alert"><Icon name="alert" /><span>{(order === 'failed' || beginFailed) && message ? `Saqlanmadi. ${message}` : 'Saqlanmadi'}</span></span>
        <Button kind="link" onClick={onRetry}>Qayta saqlash</Button>
      </>
    );
  }
  if (choice) return <span className="save save--bad" role="alert"><Icon name="alert" /><span>{choice}-savolda tanlov kerak</span></span>;
  if (invalid) return <span className="save save--bad" role="alert"><Icon name="alert" /><span>Saqlanmadi: {invalid}-savolni to'g'rilang</span></span>;
  if (first('waiting', 'saving') || order === 'saving') return <span className="save" role="status"><Spinner /><span>Saqlanmoqda</span></span>;
  if (draft) return <span className="save" role="status"><Icon name="pencil" /><span>{draft}-savol qoralama</span></span>;
  // Yangi o'yin hali yaratilmagan: saqlaydigan narsaning o'zi yo'q.
  if (quizId === null) return <span className="save" role="status"><Icon name="pencil" /><span>Yangi o'yin</span></span>;
  return <span className="save" role="status"><Icon name="check" /><span>Saqlandi {timeText(savedAt)}</span></span>;
}

function Loading() {
  return (
    <main className="ed" aria-busy="true">
      <div className="slides">{Array.from({ length: 5 }, (_, i) => <Skeleton key={i} width="100%" height="6rem" />)}</div>
      <div className="ed__orta"><Skeleton width="100%" height="8rem" /><Skeleton width="100%" height="12rem" /></div>
      <div className="xossa"><Skeleton width="100%" height="20rem" /></div>
    </main>
  );
}
