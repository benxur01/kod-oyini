import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { hasCode, messageOf } from '../api/http';
import type { Quiz, Task } from '../api/types';
import { dayText, timeText } from '../lib/format';
import { Shell } from '../site/Shell';
import { AnswerFace, answerClass, PointsSticker, TYPE_NAMES } from '../ui/Choice';
import { CodeBlock, Output } from '../ui/Code';
import { Button } from '../ui/controls';
import { Badge, EmptyState, Notice, Skeleton, Toast } from '../ui/display';
import { useSurface } from '../ui/surface';
import { teacherApi } from './api';
import { timeName } from './quiz/fields';
import { QuizMenu, TryDialog, type Message } from './QuizMenu';
import { useOpenRoom } from './rooms';

const LAST_REPORTS = 5;

/** O'yin sahifasi: savollari, necha marta o'ynalgani, boshlash va hisobotlari. */
export function QuizPage({ quizId }: { quizId: string }) {
  useSurface('ish', 'calm');
  const navigate = useNavigate();
  const quiz = useQuery({ queryKey: ['quiz', quizId], queryFn: () => teacherApi.quiz(quizId), staleTime: 0 });
  const [message, setMessage] = useState<Message | null>(null);
  const missing = hasCode(quiz.error, 'NOT_FOUND');
  const library = () => void navigate('/oqituvchi');
  return (
    <Shell>
      <Button kind="link" icon="left" onClick={library}>O'yinlarim</Button>
      {message && <Toast tone={message.tone}>{message.text}</Toast>}
      {quiz.data && !missing ? <Details quiz={quiz.data} notify={setMessage} />
        : quiz.isError ? (
          <EmptyState icon={missing ? 'search' : 'warn'} error title={missing ? "O'yin topilmadi" : "O'yin ochilmadi"}
            text={missing ? "Bu o'yin o'chirilgan yoki boshqa hisobga tegishli." : messageOf(quiz.error)}>
            {!missing && <Button kind="primary" icon="refresh" network onClick={() => void quiz.refetch()}>Qayta urinish</Button>}
          </EmptyState>
        ) : <div className="stack" aria-busy="true" aria-label="Yuklanmoqda"><Skeleton width="60%" height="2.5rem" />{[1, 2, 3].map(i => <Skeleton key={i} width="100%" height="8rem" />)}</div>}
    </Shell>
  );
}

function Details({ quiz, notify }: { quiz: Quiz; notify(message: Message): void }) {
  const navigate = useNavigate();
  const { id, title, description, tasks } = quiz;
  // Sahifa proyektorda ochiq turgan bo'lishi mumkin: javoblar so'ralgandagina chiqadi.
  const [answers, setAnswers] = useState(false);
  const [trying, setTrying] = useState(false);
  const stats = useQuery({ queryKey: ['quiz-stats', id], queryFn: () => teacherApi.quizStats(id), staleTime: 0 });
  const start = useOpenRoom();
  const edit = () => void navigate(`/oqituvchi/muharrir/${id}`);
  const empty = tasks.length === 0;
  return (
    <div className="oyin">
      <header className="oyin__bosh">
        <h1 className="h1">{title}</h1>
        {description && <p className="lead oyin__tavsif">{description}</p>}
        <ul className="oyin__sonlar">
          <li><b>{tasks.length}</b> ta savol</li>
          {stats.data && <><li><b>{stats.data.games}</b> marta o'ynalgan</li><li><b>{stats.data.players}</b> o'quvchi qatnashgan</li></>}
        </ul>
      </header>
      <aside className="oyin__yon">
        <div className="card oyin__amal">
          {start.isError && <Notice tone="bad">{messageOf(start.error)}</Notice>}
          <Button kind="primary" big block icon="play" network busy={start.isPending} disabled={empty} onClick={() => start.mutate({ quizId: id })}>Jonli boshlash</Button>
          <Button block icon="eye" disabled={empty} onClick={() => setTrying(true)}>Sinab ko'rish</Button>
          <div className="oyin__juft">
            <Button icon="pencil" network onClick={edit}>Tahrirlash</Button>
            <QuizMenu quiz={{ id, title, taskCount: tasks.length }} notify={notify}
              onCopied={copy => void navigate(`/oqituvchi/oyinlar/${copy.id}`)} onDeleted={() => void navigate('/oqituvchi', { replace: true })} />
          </div>
        </div>
        <LastReports quizId={id} />
      </aside>
      <section className="oyin__savollar" aria-label="Savollar">
        <div className="row row--between">
          <h2 className="h2">Savollar</h2>
          {!empty && <Button icon={answers ? 'eyeoff' : 'eye'} aria-pressed={answers} onClick={() => setAnswers(!answers)}>{answers ? 'Javoblarni yashirish' : "Javoblarni ko'rsatish"}</Button>}
        </div>
        {empty ? (
          <div className="card empty--card"><EmptyState icon="pencil" title="Hali savol yo'q" text="O'ynash uchun kamida bitta savol kerak.">
            <Button kind="primary" icon="plus" network onClick={edit}>Savol qo'shish</Button>
          </EmptyState></div>
        ) : <ol className="savollar">{tasks.map((task, i) => <TaskCard key={task.id} task={task} number={i + 1} answers={answers} />)}</ol>}
      </section>
      {trying && <TryDialog quizId={id} onClose={() => setTrying(false)} />}
    </div>
  );
}

function TaskCard({ task, number, answers }: { task: Task; number: number; answers: boolean }) {
  const code = task.type === 'CODE';
  const shown = code ? task.starterCode : task.codeBlock;
  return (
    <li className="card savol">
      <p className="savol__tepa"><b className="savol__raqam">{number}</b><Badge>{TYPE_NAMES[task.type]}</Badge><Badge icon="clock">{timeName(task.timeLimitSeconds)}</Badge>
        {task.points === 'STANDARD' ? <Badge>Odatdagi ball</Badge> : <PointsSticker mode={task.points} className="savol__ball" />}</p>
      <h3 className="savol__matn">{code ? task.title : task.statement}</h3>
      {code && <p className="savol__shart">{task.statement}</p>}
      {shown.trim() && <CodeBlock code={shown} label={code ? "Boshlang'ich kod" : 'Savoldagi kod'} {...(code && { name: "Boshlang'ich kod" })} />}
      {answers && (code ? (
        <>
          {task.solution.trim() ? <CodeBlock code={task.solution} label="Yechim" name="Yechim" /> : <p className="muted">Yechim yozilmagan.</p>}
          <div className="stack-s"><p className="strong small">Namuna testning natijasi</p><Output label="Kutilgan natija">{task.sampleOutput}</Output></div>
        </>
      ) : (
        <ol className="savol__javoblar" aria-label="Javoblar">
          {task.answers.map(({ text, correct }, i) => {
            const state = correct ? 'right' : 'wrong';
            return <li key={i} className={answerClass(i, state)}><AnswerFace index={i} text={text} state={state} /></li>;
          })}
        </ol>
      ))}
    </li>
  );
}

function LastReports({ quizId }: { quizId: string }) {
  const games = useQuery({ queryKey: ['games', 'finished', quizId], queryFn: () => teacherApi.games('finished', 0, LAST_REPORTS, quizId), staleTime: 0 });
  if (!games.data) return null;
  return (
    <section className="card oyin__hisobot" aria-label="Oxirgi hisobotlar">
      <h2 className="strong">Oxirgi hisobotlar</h2>
      {games.data.items.length ? (
        <ul>
          {games.data.items.map(({ id, startedAt, createdAt, playerCount, correctPercent }) => {
            const at = startedAt ?? createdAt;
            return (
              <li key={id}><Link to={`/oqituvchi/hisobot/${id}`}>{dayText(at)}, {timeText(at, new Date(at))}</Link>
                <span className="small">{playerCount} o'quvchi{correctPercent !== null && `, ${correctPercent}% to'g'ri`}</span></li>
            );
          })}
        </ul>
      ) : <p className="muted small">Bu o'yin hali o'ynab tugatilmagan.</p>}
    </section>
  );
}
