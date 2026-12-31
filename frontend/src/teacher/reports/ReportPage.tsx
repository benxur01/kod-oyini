import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Fragment, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { useNavigate, useParams } from 'react-router';
import { hasCode, messageOf } from '../../api/http';
import type { AnswerStatus, PlayerRow, Report, TaskRow } from '../../api/types';
import { fullDate, number, timeText } from '../../lib/format';
import { Shell } from '../../site/Shell';
import { LETTERS, answerLabel, TYPE_NAMES } from '../../ui/Choice';
import { Button } from '../../ui/controls';
import { Badge, EmptyState, Notice, Skeleton, Toast } from '../../ui/display';
import { Icon, Spinner, type IconName } from '../../ui/Icon';
import { useSurface } from '../../ui/surface';
import { teacherApi } from '../api';
import { Codes } from '../Codes';
import { useOpenRoom } from '../rooms';
import { DeleteReport } from './DeleteReport';
import { saveFile } from './file';
import {
  correctPercent, countsText, durationText, hardTasks, isEmpty, LOW, needHelp, nextSort, NONE, playerColumns, sorted, taskColumns, unfinished, type Column, type Sort,
} from './report';

const TABS = [['summary', 'Umumiy'], ['players', 'Ishtirokchilar'], ['tasks', 'Savollar']] as const;
type View = typeof TABS[number][0];

export function ReportPage() {
  useSurface('ish', 'calm');
  const { gameId = '' } = useParams();
  const navigate = useNavigate();
  const queries = useQueryClient();
  const [view, setView] = useState<View>('summary');
  const query = useQuery({ queryKey: ['report', gameId], queryFn: () => teacherApi.report(gameId), staleTime: 0 });
  const download = useMutation({ mutationFn: () => teacherApi.reportFile(gameId, view === 'tasks' ? 'tasks' : 'players'), onSuccess: saveFile });
  const report = query.data;
  const missing = hasCode(query.error, 'NOT_FOUND');
  const empty = report !== undefined && isEmpty(report);
  const [deleting, setDeleting] = useState(false);
  const onDeleted = () => {
    queries.removeQueries({ queryKey: ['games', 'finished'] });
    return navigate('/oqituvchi/hisobotlar', { replace: true });
  };

  return (
    <Shell>
      <Button kind="link" icon="left" onClick={() => void navigate('/oqituvchi/hisobotlar')}>Hisobotlar</Button>
      <div className="pagehead">
        <div>
          <h1 className="h1">{report ? `Hisobot: ${report.quizTitle}` : 'Hisobot'}</h1>
          {report && <p className="muted">{when(report)}</p>}
        </div>
        <div className="pagehead__acts">
          {report?.finishedAt && <Button kind="link" icon="trash" network onClick={() => setDeleting(true)}>Hisobotni o'chirish</Button>}
          <Button icon="download" network busy={download.isPending} disabled={!report || empty} onClick={() => download.mutate()}>CSV yuklab olish</Button>
        </div>
      </div>
      {download.isError && <Toast tone="bad">Fayl yuklanmadi. {messageOf(download.error)}</Toast>}
      {report ? empty ? (
        <div className="card empty--card">
          <EmptyState icon="chart" title="Hisobot uchun javob yo'q" text="Bu o'yinda hech kim javob yubormadi. O'yinni qayta o'tkazib ko'ring.">
            <Button kind="primary" onClick={() => void navigate('/oqituvchi')}>O'yinlarim</Button>
          </EmptyState>
        </div>
      ) : <Tabs report={report} view={view} onView={setView} />
        : query.isError ? (
          <EmptyState icon={missing ? 'search' : 'warn'} error title={missing ? 'Hisobot topilmadi' : 'Hisobot ochilmadi'}
            text={missing ? "Bu o'yin yo'q yoki boshqa hisobga tegishli." : `Natijalar saqlangan. ${messageOf(query.error)}`}>
            {!missing && <Button kind="primary" icon="refresh" network busy={query.isFetching} onClick={() => void query.refetch()}>Qayta urinish</Button>}
          </EmptyState>
        ) : <Loading />}
      {deleting && <DeleteReport gameId={gameId} onDeleted={onDeleted} onClose={() => setDeleting(false)} />}
    </Shell>
  );
}

const when = ({ startedAt, finishedAt }: Report) =>
  [startedAt && `${fullDate(startedAt)}, ${timeText(startedAt, new Date(startedAt))}`, !finishedAt && "o'yin hali tugamagan"].filter(Boolean).join(', ');

function Loading() {
  return (
    <div className="stack" aria-busy="true">
      <p className="row strong" role="status"><Spinner />Hisobot tayyorlanmoqda</p>
      <div className="tiles">{[1, 2, 3, 4].map(i => <Skeleton key={i} width="100%" height="6rem" />)}</div>
      <div className="card stack">{Array.from({ length: 8 }, (_, i) => <Skeleton key={i} width="100%" height="2rem" />)}</div>
    </div>
  );
}

function Tabs({ report, view, onView }: { report: Report; view: View; onView(view: View): void }) {
  const tabs = useRef<HTMLDivElement>(null);
  /** Ochib qo'yilgan qator: umumiy sahifadagi savol yoki ism bosilsa, u o'z jadvalida ochiq turadi. */
  const [opened, setOpened] = useState<string | null>(null);
  const show = (next: View, row: string) => {
    setOpened(row);
    onView(next);
  };
  const onKey = (event: KeyboardEvent) => {
    const step = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
    if (!step) return;
    const next = TABS[(TABS.findIndex(([id]) => id === view) + step + TABS.length) % TABS.length]![0];
    onView(next);
    tabs.current?.querySelector<HTMLElement>(`#tab-${next}`)?.focus();
  };
  const { players, tasks } = report;
  return (
    <>
      <div className="tabs" role="tablist" aria-label="Hisobot bo'limlari" tabIndex={-1} ref={tabs} onKeyDown={onKey}>
        {TABS.map(([id, name]) => (
          <button key={id} type="button" role="tab" className="tab" id={`tab-${id}`} aria-selected={view === id} aria-controls="hisobot-bolimi"
            tabIndex={view === id ? 0 : -1} onClick={() => { setOpened(null); onView(id); }}>{name}</button>
        ))}
      </div>
      <div id="hisobot-bolimi" role="tabpanel" aria-labelledby={`tab-${view}`} className="stack">
        {view === 'summary' ? <Summary report={report} onTask={task => show('tasks', String(task.index))} onPlayer={player => show('players', player.nickname)} />
          : view === 'players' ? (
            <Table key="players" caption="O'quvchilar bo'yicha natija" rows={players} columns={playerColumns(tasks)} rowKey={row => row.nickname} heading={1} opened={opened} renderMore={row => <PlayerAnswers player={row} tasks={tasks} />} />
          ) : (
            <Table key="tasks" caption="Savollar bo'yicha natija" rows={tasks} columns={taskColumns()} rowKey={row => String(row.index)} heading={0} opened={opened} renderMore={row => <TaskAnswers gameId={report.gameId} task={row} />} />
          )}
        {view !== 'summary' && tasks.some(({ points }) => points === 'NONE') && <p className="small muted">Ballsiz savollar foizga kirmaydi.</p>}
      </div>
    </>
  );
}

// ---- Umumiy

function Summary({ report, onTask, onPlayer }: { report: Report; onTask(task: TaskRow): void; onPlayer(player: PlayerRow): void }) {
  const { players, tasks, durationSeconds, quizId, settings } = report;
  const navigate = useNavigate();
  const again = useOpenRoom();
  const percent = correctPercent(tasks);
  const hard = hardTasks(tasks);
  const help = needHelp(report);
  const left = unfinished(players);
  return (
    <>
      <section className="card umumiy" aria-label="O'yin natijasi">
        <Ring percent={percent} />
        <dl className="umumiy__sonlar">
          <div><dt>O'quvchilar</dt><dd className="display">{players.length}</dd></div>
          <div><dt>Savollar</dt><dd className="display">{tasks.length}</dd></div>
          {durationSeconds !== null && <div><dt>Davomiyligi</dt><dd className="display">{durationText(durationSeconds)}</dd></div>}
        </dl>
        <div className="umumiy__amal">
          {again.isError && <Notice tone="bad">{messageOf(again.error)}</Notice>}
          {quizId === null ? <p className="muted small">Bu o'yin o'chirilgan, qayta o'ynab bo'lmaydi.</p> : (
            <>
              <Button kind="primary" icon="refresh" network busy={again.isPending} onClick={() => again.mutate({ quizId, settings })}>Yana o'ynash</Button>
              <Button kind="link" onClick={() => void navigate(`/oqituvchi/oyinlar/${quizId}`)}>O'yinni ko'rish</Button>
            </>
          )}
        </div>
      </section>
      {tasks.some(({ points }) => points === 'NONE') && <p className="small muted">Ballsiz savollar foizga kirmaydi.</p>}
      <div className="ajrat">
        <Group icon="warn" title="Qiyin savollar" note={`To'g'ri javob ${LOW}% dan kam`} empty="Bunday savol yo'q."
          items={hard.map(({ row, percent }) => ({ key: String(row.index), text: `${row.index + 1}. ${row.text}`, value: `${percent}%`, onOpen: () => onTask(row) }))} />
        <Group icon="users" title="Yordam kerak" note={`To'g'ri javobi ${LOW}% dan kam o'quvchilar`} empty="Bunday o'quvchi yo'q."
          items={help.map(({ row, percent }) => ({ key: row.nickname, text: row.nickname, value: `${percent}%`, onOpen: () => onPlayer(row) }))} />
        <Group icon="clock" title="Oxirigacha bormadi" note="Boshida javob bergan, oxirgi savollarga bermagan" empty="Hamma oxirigacha qatnashdi."
          items={left.map(row => ({ key: row.nickname, text: row.nickname, value: `${row.missing} ta javobsiz`, onOpen: () => onPlayer(row) }))} />
      </div>
    </>
  );
}

const ROUND = 2 * Math.PI * 42;

function Ring({ percent }: { percent: number | null }) {
  return (
    <div className="halqa" role="img" aria-label={percent === null ? "To'g'ri javoblar foizi yo'q" : `To'g'ri javoblar ${percent}%`}>
      <svg viewBox="0 0 100 100" aria-hidden="true">
        <circle cx="50" cy="50" r="42" className="halqa__chekka" /><circle cx="50" cy="50" r="42" className="halqa__fon" />
        {percent !== null && percent > 0 && <circle cx="50" cy="50" r="42" className="halqa__qism" strokeDasharray={`${ROUND * percent / 100} ${ROUND}`} />}
      </svg>
      <p aria-hidden="true"><b className="display">{percent === null ? "yo'q" : `${percent}%`}</b><span>to'g'ri</span></p>
    </div>
  );
}

const SHOWN = 5;

function Group({ icon, title, note, empty, items }: {
  icon: IconName; title: string; note: string; empty: string; items: { key: string; text: string; value: string; onOpen(): void }[];
}) {
  const [all, setAll] = useState(false);
  return (
    <section className="card guruh" aria-label={title}>
      <h2 className="strong guruh__nom"><Icon name={icon} />{title}{items.length > 0 && <Badge>{items.length}</Badge>}</h2>
      <p className="small muted">{note}</p>
      {items.length ? (
        <ul>
          {items.slice(0, all ? undefined : SHOWN).map(({ key, text, value, onOpen }) => (
            <li key={key}><button type="button" className="guruh__band" onClick={onOpen}><span className="guruh__matn">{text}</span><b>{value}</b></button></li>
          ))}
        </ul>
      ) : <p className="strong">{empty}</p>}
      {items.length > SHOWN && !all && <Button kind="link" onClick={() => setAll(true)}>Yana {items.length - SHOWN} tasi</Button>}
    </section>
  );
}

// ---- Ochilgan qatorlar

const STATUS: Record<AnswerStatus, [text: string, icon: IconName, tone: 'ok' | 'bad' | 'part' | 'sky' | undefined]> = {
  CORRECT: ["To'g'ri", 'check', 'ok'], PARTIAL: ['Qisman', 'half', 'part'], WRONG: ['Xato', 'x', 'bad'], SKIPPED: ["O'tkazdi", 'skip', 'sky'],
  MISSING: ["Javob yo'q", 'clock', undefined], UNGRADED: ['Tekshirilmadi', 'info', undefined], PENDING: ['Tekshirilmadi', 'info', undefined],
};

function PlayerAnswers({ player, tasks }: { player: PlayerRow; tasks: readonly TaskRow[] }) {
  const { answers } = player;
  const byIndex = new Map(answers.map(answer => [answer.index, answer]));
  return (
    <div className="stack">
      <p className="small strong">Javoblari: {countsText(player)}</p>
      <ol className="javobi">
        {tasks.map(task => {
          const own = byIndex.get(task.index);
          const [text, icon, tone] = STATUS[own?.status ?? 'MISSING'];
          const chosen = own?.answer != null ? task.answers?.[own.answer] : undefined;
          return (
            <li key={task.index}>
              <span className="javobi__savol"><b>{task.index + 1}.</b> {task.text}{chosen && <span className="small javobi__tanlov">Javobi: {answerLabel(own!.answer!, chosen.text)}</span>}</span>
              {own ? <Badge tone={task.points === 'NONE' ? undefined : tone} icon={icon}>{text}</Badge> : <Badge>Hali kirmagan edi</Badge>}
              <span className="javobi__ball">{task.points === 'NONE' ? 'ballsiz' : `${number(own?.points ?? 0)} ball`}</span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

function TaskAnswers({ gameId, task }: { gameId: string; task: TaskRow }) {
  const { answers, averageSeconds, gameTaskId, type } = task;
  const most = Math.max(1, ...(answers ?? []).map(({ count }) => count));
  return (
    <div className="stack">
      <p className="small strong">{TYPE_NAMES[type]}: {countsText(task)}. O'rtacha vaqt: {durationText(averageSeconds)}</p>
      {answers ? (
        <ul className="sonlar">
          {answers.map(({ text, correct, count }, i) => (
            <li key={i}>
              <span className={`sonlar__harf answer--${LETTERS[i]!.toLowerCase()}`}>{LETTERS[i]}</span>
              <span className="sonlar__matn">{text}{correct && <Badge tone="ok" icon="check">To'g'ri javob</Badge>}</span>
              <span className={`sonlar__chiziq answer--${LETTERS[i]!.toLowerCase()}`} aria-hidden="true"><i style={{ width: `${count / most * 100}%` }} /></span>
              <b className="sonlar__son">{count}<span className="sr"> ta o'quvchi</span></b>
            </li>
          ))}
        </ul>
      ) : <Codes gameId={gameId} taskId={gameTaskId} hidden={false} />}
    </div>
  );
}

// ---- Jadval

function Cell<T>({ column, row }: { column: Column<T>; row: T }) {
  const value = column.value(row);
  if (!column.bar) return column.text?.(row) ?? value;
  if (value === NONE) return column.none?.(row) ?? "yo'q";
  return <span className="pct"><span className="pct__bar progress progress--thin" aria-hidden="true"><span className="progress__fill" style={{ width: `${value}%` }} /></span><b>{value}%</b></span>;
}

interface TableProps<T> {
  caption: string;
  rows: T[];
  columns: Column<T>[];
  /** Qator sarlavhasi bo'ladigan ustun: ochadigan tugma ham shunda */
  heading: number;
  opened: string | null;
  rowKey(row: T): string;
  /** Qator bosilganda ostida chiqadigan tafsilot */
  renderMore(row: T): ReactNode;
}

function Table<T>({ caption, rows, columns, heading, opened, rowKey, renderMore }: TableProps<T>) {
  // Server allaqachon birinchi ustun bo'yicha tartiblab beradi.
  const [sort, setSort] = useState<Sort>({ column: 0, descending: false });
  const [open, setOpen] = useState(opened);
  return (
    <div className="table-wrap">
      <table className="table table--ochiladi">
        <caption className="sr">{caption}</caption>
        <thead><tr>
          {columns.map((column, i) => {
            const active = sort.column === i;
            return (
              <th key={column.name} scope="col" className={alignment(column, i, heading)} aria-sort={active ? sort.descending ? 'descending' : 'ascending' : undefined}>
                <button type="button" className="table__sort" onClick={() => setSort(nextSort(columns, sort, i))}>
                  {column.name}{active && <Icon name={sort.descending ? 'down' : 'up'} />}
                </button>
              </th>
            );
          })}
        </tr></thead>
        <tbody>
          {sorted(rows, columns, sort).map(row => {
            const key = rowKey(row);
            const shown = open === key;
            return (
              <Fragment key={key}>
                <tr className={shown ? 'is-open' : ''}>
                  {columns.map((column, i) => i === heading ? (
                    <th key={column.name} scope="row">
                      <button type="button" className="table__ochish" aria-expanded={shown} onClick={() => setOpen(shown ? null : key)}>
                        <Icon name="right" /><span><Cell column={column} row={row} /></span>
                      </button>
                    </th>
                  ) : <td key={column.name} className={alignment(column, i, heading)}><Cell column={column} row={row} /></td>)}
                </tr>
                {shown && <tr className="table__ichi"><td colSpan={columns.length}>{renderMore(row)}</td></tr>}
              </Fragment>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

const alignment = <T,>(column: Column<T>, index: number, heading: number) =>
  `${column.numeric && !column.bar && index !== heading ? 'num' : ''} ${column.extra ? 'ortiqcha' : ''}`;
