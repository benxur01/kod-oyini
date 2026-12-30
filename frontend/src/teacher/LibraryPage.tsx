import { keepPreviousData, useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router';
import { messageOf } from '../api/http';
import type { GameStatus, QuizSummary } from '../api/types';
import { dayText, pinText } from '../lib/format';
import { Button, Input } from '../ui/controls';
import { CodeSticker, EmptyState, Page, Skeleton, Toast } from '../ui/display';
import { useSurface } from '../ui/surface';
import { teacherApi } from './api';
import { NewQuizDialog } from './NewQuizDialog';
import { Topbar } from './Topbar';

const PAGE_SIZE = 24;
const COVERS = [['def', 'lime'], ['class', 'sky'], ['super()', 'yellow'], ['self', 'lime'], ['__str__', 'sky'], ['open()', 'yellow']] as const;

const quizzesOptions = (q: string) => ({
  queryKey: ['quizzes', q],
  queryFn: ({ pageParam, signal }: { pageParam: number; signal: AbortSignal }) => teacherApi.quizzes(q, pageParam, PAGE_SIZE, signal),
  initialPageParam: 0,
  getNextPageParam: (last: { page: number; size: number; total: number }) =>
    (last.page + 1) * last.size < last.total ? last.page + 1 : undefined,
});

export function LibraryPage() {
  useSurface('ish', 'calm');
  const [text, setText] = useState('');
  const [q, setQ] = useState('');
  const [creating, setCreating] = useState(false);
  const navigate = useNavigate();
  const client = useQueryClient();
  useEffect(() => {
    const timer = setTimeout(() => setQ(text.trim()), 300);
    return () => clearTimeout(timer);
  }, [text]);

  const all = useInfiniteQuery(quizzesOptions(''));
  const list = useInfiniteQuery({ ...quizzesOptions(q), placeholderData: keepPreviousData });
  const start = useMutation({
    mutationFn: (quizId: string) => teacherApi.createGame(quizId),
    onSuccess: game => navigate(`/oqituvchi/oyin/${game.id}`),
  });

  const edit = (quizId: string) => void navigate(`/oqituvchi/muharrir/${quizId}`);

  const total = all.data?.pages[0]?.total;
  const found = list.data?.pages[0]?.total ?? 0;
  const items = list.data?.pages.flatMap(page => page.items) ?? [];
  const empty = total === 0;
  const failed = list.isError && !list.data;

  const summary = failed ? "Ro'yxat ochilmadi" : total === undefined || list.isPending ? "O'yinlar yuklanmoqda"
    : empty ? "Bu yerda siz tuzgan o'yinlar turadi" : q ? `${total} ta o'yindan ${found} tasi mos keldi` : `${total} ta o'yin`;

  return (
    <Page>
      <Topbar />
      <main className="wrap">
        <div className="pagehead">
          <div><h1 className="h1">O'yinlarim</h1><p className="muted" role="status">{summary}</p></div>
          <div className="pagehead__acts">
            {!empty && (
              <form className="search" role="search" onSubmit={event => event.preventDefault()}>
                <Input id="qidir" label="O'yin qidirish" hideLabel icon="search" type="search" placeholder="O'yin nomi" value={text}
                  onChange={event => setText(event.target.value)} />
              </form>
            )}
            <Button icon="chart" onClick={() => void navigate('/oqituvchi/hisobotlar')}>Hisobotlar</Button>
            <Button kind={failed || empty ? 'secondary' : 'primary'} icon="plus" network onClick={() => setCreating(true)}>Yangi o'yin</Button>
          </div>
        </div>
        <OpenGames />
        {start.isError && <Toast tone="bad">{messageOf(start.error)}</Toast>}
        {failed ? (
          <EmptyState icon="warn" error title="O'yinlar ochilmadi" text={messageOf(list.error)}>
            <Button kind="primary" icon="refresh" network onClick={() => { void list.refetch(); void all.refetch(); }}>Qayta urinish</Button>
          </EmptyState>
        ) : list.isPending || total === undefined ? <LoadingGrid />
          : empty ? (
            <div className="card empty--card">
              <EmptyState icon="code" title="Hali o'yin yo'q" text="O'zingiz tuzing yoki tayyor 50 ta topshiriqdan tanlang.">
                <Button kind="primary" icon="plus" network onClick={() => setCreating(true)}>O'yin tuzish</Button>
              </EmptyState>
            </div>
          ) : !items.length ? (
            <EmptyState icon="search" title="Hech narsa topilmadi" text={`"${q}" degan o'yin yo'q. Boshqa so'z bilan qidiring.`}>
              <Button icon="x" onClick={() => { setText(''); setQ(''); }}>Qidiruvni tozalash</Button>
            </EmptyState>
          ) : (
            <>
              <ul className="quizgrid">
                {items.map((quiz, i) => (
                  <QuizCard key={quiz.id} quiz={quiz} order={i} busy={start.isPending && start.variables === quiz.id}
                    disabled={start.isPending} onStart={() => start.mutate(quiz.id)} onEdit={() => edit(quiz.id)} />
                ))}
              </ul>
              {list.hasNextPage && (
                <div className="row row--center">
                  <Button network busy={list.isFetchingNextPage} onClick={() => void list.fetchNextPage()}>Yana ko'rsatish</Button>
                </div>
              )}
            </>
          )}
      </main>
      {creating && (
        <NewQuizDialog onClose={() => setCreating(false)} onCreated={(quiz, blank) => {
          if (blank) return edit(quiz.id);
          setCreating(false);
          setText('');
          setQ('');
          void client.invalidateQueries({ queryKey: ['quizzes'] });
        }} />
      )}
    </Page>
  );
}

const PHASES: Record<GameStatus, string> = {
  LOBBY: "o'quvchilar kutilmoqda", COUNTDOWN: 'savol ochilmoqda', QUESTION: 'savol ochiq', GRADING: 'javoblar tekshirilmoqda',
  REVEAL: 'natija ochiq', SCOREBOARD: 'reyting ochiq', PODIUM: "g'oliblar ochiq", FINISHED: 'tugagan',
};

/** Sahifa yopilib qolgan yoki kompyuter almashgan bo'lsa, o'qituvchi o'yinga shu yerdan qaytadi. */
function OpenGames() {
  const navigate = useNavigate();
  // gcTime 0: yakunlangan o'yin keshdan bir lahza ko'rinib o'tmasin.
  const open = useQuery({ queryKey: ['games', 'open'], queryFn: () => teacherApi.games('open', 0, 10), staleTime: 0, gcTime: 0 });
  if (!open.data?.items.length) return null;
  return (
    <section className="opengames" aria-label="Davom etayotgan o'yinlar">
      {open.data.items.map(game => (
        <div key={game.id} className="card card--lime opengame">
          <div className="opengame__text">
            <p className="small strong">Davom etayotgan o'yin</p>
            <h2 className="h2">{game.quizTitle}</h2>
            <p className="small">{[game.index >= 0 && `${game.index + 1}-savol / ${game.total}`, PHASES[game.status], `${game.playerCount} o'quvchi`].filter(Boolean).join(', ')}</p>
          </div>
          <p className="opengame__pin"><span className="small strong">PIN</span> <b className="display">{pinText(game.pin ?? '')}</b></p>
          <Button icon="play" network aria-label={`O'yinga qaytish: ${game.quizTitle}`} onClick={() => void navigate(`/oqituvchi/oyin/${game.id}`)}>O'yinga qaytish</Button>
        </div>
      ))}
    </section>
  );
}

function QuizCard({ quiz, order, busy, disabled, onStart, onEdit }:
  { quiz: QuizSummary; order: number; busy: boolean; disabled: boolean; onStart(): void; onEdit(): void }) {
  const [code, color] = COVERS[order % COVERS.length]!;
  return (
    <li className="card quiz">
      <div className={`quiz__top card--${color}`}><CodeSticker className={order % 2 ? 'tilt-r' : 'tilt-ll'}>{code}</CodeSticker></div>
      <div className="quiz__body">
        <h2 className="h2 quiz__name">{quiz.title}</h2>
        <p className="muted small">{quiz.taskCount} ta savol</p>
        <p className="small strong">{quiz.lastPlayedAt ? `Oxirgi o'yin: ${dayText(quiz.lastPlayedAt)}` : "Hali o'ynalmagan"}</p>
        <div className="row quiz__acts">
          <Button icon="play" network busy={busy} disabled={(disabled && !busy) || quiz.taskCount === 0} aria-label={`Boshlash: ${quiz.title}`} onClick={onStart}>
            {busy ? 'Ochilmoqda' : 'Boshlash'}
          </Button>
          <Button kind="link" network aria-label={`Tahrirlash: ${quiz.title}`} onClick={onEdit}>Tahrirlash</Button>
        </div>
      </div>
    </li>
  );
}

function LoadingGrid() {
  return (
    <ul className="quizgrid" aria-busy="true" aria-label="Yuklanmoqda">
      {Array.from({ length: 6 }, (_, i) => (
        <li key={i} className="card quiz">
          <div className="quiz__top"><Skeleton width="100%" height="100%" /></div>
          <div className="quiz__body"><Skeleton width="75%" height="1.5rem" /><Skeleton width="55%" height="1.125rem" /><Skeleton width="8rem" height="3rem" /></div>
        </li>
      ))}
    </ul>
  );
}
