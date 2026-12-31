import { keepPreviousData, useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Link, useMatch, useNavigate, useSearchParams } from 'react-router';
import { messageOf } from '../api/http';
import type { GameStatus, QuizSummary } from '../api/types';
import { dayText, pinText } from '../lib/format';
import { readJson, storage } from '../lib/storage';
import { Shell } from '../site/Shell';
import { LETTERS, SHORT_TYPES } from '../ui/Choice';
import { Button } from '../ui/controls';
import { Badge, CodeSticker, EmptyState, Skeleton, Toast } from '../ui/display';
import { Icon } from '../ui/Icon';
import { useSurface } from '../ui/surface';
import { teacherApi, type QuizSort } from './api';
import { NewQuizDialog } from './NewQuizDialog';
import { draftedQuizzes } from './quiz/drafts';
import { timeName } from './quiz/fields';
import { QuizMenu, type Message } from './QuizMenu';
import { useOpenRoom } from './rooms';

const PAGE_SIZE = 24;
const COLORS = ['lime', 'sky', 'yellow'] as const;

/** Ko'rinish va tartib shu brauzerda eslab qolinadi. */
const LOOK = 'kod-oyini:royxat';
interface Look {
  list: boolean;
  sort: QuizSort;
}
const savedLook = (): Look => {
  const saved = readJson<Partial<Look>>(storage, LOOK);
  return { list: saved?.list === true, sort: saved?.sort === 'title' ? 'title' : 'updated' };
};

const quizzesOptions = (q: string, sort: QuizSort) => ({
  queryKey: ['quizzes', q, sort],
  queryFn: ({ pageParam, signal }: { pageParam: number; signal: AbortSignal }) => teacherApi.quizzes(q, sort, pageParam, PAGE_SIZE, signal),
  initialPageParam: 0,
  getNextPageParam: (last: { page: number; size: number; total: number }) =>
    (last.page + 1) * last.size < last.total ? last.page + 1 : undefined,
});

export function LibraryPage() {
  useSurface('ish', 'calm');
  const [params] = useSearchParams();
  const q = (params.get('q') ?? '').trim();
  const navigate = useNavigate();
  // "Yangi o'yin" oynasi manzildan ochiladi: "Yaratish" boshqa sahifadan ham, kirishdan keyin ham shu yerga keladi.
  const creating = useMatch('/oqituvchi/yangi') !== null;
  const create = () => void navigate('/oqituvchi/yangi', { replace: true });
  const closeDialog = async () => { await navigate('/oqituvchi', { replace: true }); };
  const [look, setLook] = useState(savedLook);
  const [message, setMessage] = useState<Message | null>(null);
  const change = (next: Partial<Look>) => {
    const changed = { ...look, ...next };
    setLook(changed);
    storage.setItem(LOOK, JSON.stringify(changed));
  };

  const all = useInfiniteQuery(quizzesOptions('', look.sort));
  const list = useInfiniteQuery({ ...quizzesOptions(q, look.sort), placeholderData: keepPreviousData });
  const start = useOpenRoom();
  const drafted = draftedQuizzes(storage);

  const edit = (quizId: string) => void navigate(`/oqituvchi/muharrir/${quizId}`);

  const total = all.data?.pages[0]?.total;
  const found = list.data?.pages[0]?.total ?? 0;
  const items = list.data?.pages.flatMap(page => page.items) ?? [];
  const empty = total === 0;
  const failed = list.isError && !list.data;

  const summary = failed ? "Ro'yxat ochilmadi" : total === undefined || list.isPending ? "O'yinlar yuklanmoqda"
    : empty ? "Bu yerda siz tuzgan o'yinlar turadi" : q ? `${total} ta o'yindan ${found} tasi mos keldi` : `${total} ta o'yin`;

  return (
    <Shell>
      <div className="pagehead">
        <div><h1 className="h1">O'yinlarim</h1><p className="muted" role="status">{summary}</p></div>
        {!empty && !failed && <LookControls look={look} onChange={change} />}
      </div>
      <OpenGames />
      {start.isError && <Toast tone="bad">{messageOf(start.error)}</Toast>}
      {message && <Toast tone={message.tone}>{message.text}</Toast>}
      {failed ? (
        <EmptyState icon="warn" error title="O'yinlar ochilmadi" text={messageOf(list.error)}>
          <Button kind="primary" icon="refresh" network onClick={() => { void list.refetch(); void all.refetch(); }}>Qayta urinish</Button>
        </EmptyState>
      ) : list.isPending || total === undefined ? <LoadingGrid />
        : empty ? (
          <div className="card empty--card">
            <EmptyState icon="code" title="Hali o'yin yo'q" text="O'zingiz tuzing yoki tayyor 50 ta topshiriqdan tanlang.">
              <Button kind="primary" icon="plus" network onClick={create}>O'yin tuzish</Button>
            </EmptyState>
          </div>
        ) : !items.length ? (
          <EmptyState icon="search" title="Hech narsa topilmadi" text={`"${q}" degan o'yin yo'q. Boshqa so'z bilan qidiring.`}>
            <Button icon="x" onClick={() => void navigate('/oqituvchi', { replace: true })}>Qidiruvni tozalash</Button>
          </EmptyState>
        ) : (
          <>
            <ul className={look.list ? 'quizlist' : 'quizgrid'}>
              {items.map((quiz, i) => (
                <QuizCard key={quiz.id} quiz={quiz} order={i} drafted={drafted.has(quiz.id)} busy={start.isPending && start.variables.quizId === quiz.id}
                  disabled={start.isPending} onStart={() => start.mutate({ quizId: quiz.id })} notify={setMessage} />
              ))}
            </ul>
            {list.hasNextPage && (
              <div className="row row--center">
                <Button network busy={list.isFetchingNextPage} onClick={() => void list.fetchNextPage()}>Yana ko'rsatish</Button>
              </div>
            )}
          </>
        )}
      {creating && (
        // Avval oyna yopiladi: muharrirdan "Orqaga" bosilganda u qayta ochilmasin.
        <NewQuizDialog onClose={() => void closeDialog()} onBlank={async () => { await closeDialog(); edit('yangi'); }}
          onCreated={async quiz => { await closeDialog(); edit(quiz.id); }} />
      )}
    </Shell>
  );
}

function LookControls({ look: { list, sort }, onChange }: { look: Look; onChange(change: Partial<Look>): void }) {
  return (
    <div className="tartib">
      <label className="tartib__tanlov"><span className="strong small">Tartib</span>
        <select className="input" value={sort} onChange={event => onChange({ sort: event.target.value as QuizSort })}>
          <option value="updated">Oxirgi o'zgargan</option><option value="title">Nomi bo'yicha</option>
        </select>
      </label>
      <div className="almash" role="group" aria-label="Ko'rinish">
        {([[false, 'grid', 'Kartalar'], [true, 'rows', "Ro'yxat"]] as const).map(([value, icon, label]) => (
          <button key={label} type="button" className="almash__band" aria-pressed={list === value} aria-label={label} title={label} onClick={() => onChange({ list: value })}><Icon name={icon} /></button>
        ))}
      </div>
    </div>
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

function QuizCard({ quiz, order, drafted, busy, disabled, onStart, notify }: {
  quiz: QuizSummary; order: number; /** Shu brauzerda chala savoli bor */ drafted: boolean; busy: boolean; disabled: boolean; onStart(): void; notify(message: Message): void;
}) {
  return (
    <li className="card quiz">
      <div className={`quiz__top card--${COLORS[order % COLORS.length]}`}><FirstTask first={quiz.first} /></div>
      <div className="quiz__body">
        <h2 className="h2 quiz__name"><Link to={`/oqituvchi/oyinlar/${quiz.id}`}>{quiz.title}</Link></h2>
        <p className="small quiz__info">{quiz.taskCount} ta savol, o'zgargan: {dayText(quiz.updatedAt)}</p>
        <p className="small strong">{quiz.lastPlayedAt ? `Oxirgi o'yin: ${dayText(quiz.lastPlayedAt)}` : "Hali o'ynalmagan"}</p>
        {drafted && <p><Badge tone="part" icon="pencil">Tugallanmagan</Badge></p>}
      </div>
      <div className="quiz__acts">
        <Button icon="play" network busy={busy} disabled={(disabled && !busy) || quiz.taskCount === 0} aria-label={`Boshlash: ${quiz.title}`} onClick={onStart}>
          {busy ? 'Ochilmoqda' : 'Boshlash'}
        </Button>
        <QuizMenu quiz={quiz} notify={notify} onCopied={() => undefined} onDeleted={() => notify({ tone: 'ok', text: `O'chirildi: ${quiz.title}` })} />
      </div>
    </li>
  );
}

/** Birinchi savol kichik ekranda. Javoblarning faqat soni: ro'yxat proyektorda ochiq turgan bo'lishi mumkin. */
function FirstTask({ first }: { first: QuizSummary['first'] }) {
  if (!first) return <CodeSticker className="tilt-ll">savol yo'q</CodeSticker>;
  return (
    <div className="mini" aria-label={`Birinchi savol: ${first.title}`} role="img">
      <p className="mini__tepa"><b>{SHORT_TYPES[first.type]}</b><span>{timeName(first.timeLimitSeconds)}</span></p>
      <p className="mini__matn">{first.title}</p>
      {first.answerCount > 0 && <p className="mini__javoblar">{LETTERS.slice(0, first.answerCount).map(letter => <i key={letter} className={`answer--${letter.toLowerCase()}`} />)}</p>}
    </div>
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
