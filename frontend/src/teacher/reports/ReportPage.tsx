import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { useNavigate, useParams } from 'react-router';
import { hasCode, messageOf, type Download } from '../../api/http';
import type { Report } from '../../api/types';
import { fullDate, timeText } from '../../lib/format';
import { Button } from '../../ui/controls';
import { EmptyState, Page, Skeleton, Toast } from '../../ui/display';
import { Icon, Spinner } from '../../ui/Icon';
import { useSurface } from '../../ui/surface';
import { teacherApi } from '../api';
import { DeleteDialog } from '../DeleteDialog';
import { Topbar } from '../Topbar';
import {
  correctPercent, hardest, isEmpty, nextSort, NONE, playerColumns, sorted, taskColumns, type Column, type Sort,
} from './report';

const TABS = [['players', "O'quvchilar"], ['tasks', 'Savollar']] as const;
type View = typeof TABS[number][0];

/** Faylni brauzerning o'zi saqlaydi: token havolaga chiqmaydi. */
function saveFile({ name, content }: Download): void {
  const url = URL.createObjectURL(content);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export function ReportPage() {
  useSurface('ish', 'calm');
  const { gameId = '' } = useParams();
  const navigate = useNavigate();
  const [view, setView] = useState<View>('players');
  const query = useQuery({ queryKey: ['report', gameId], queryFn: () => teacherApi.report(gameId), staleTime: 0 });
  const download = useMutation({ mutationFn: () => teacherApi.reportFile(gameId, view), onSuccess: saveFile });
  const report = query.data;
  const missing = hasCode(query.error, 'NOT_FOUND');
  const empty = report !== undefined && isEmpty(report);
  const client = useQueryClient();
  const [deleting, setDeleting] = useState(false);
  const remove = async () => {
    await teacherApi.deleteGame(gameId);
    client.removeQueries({ queryKey: ['games', 'finished'] });
    void client.invalidateQueries({ queryKey: ['quizzes'] });
    await navigate('/oqituvchi/hisobotlar', { replace: true });
  };

  return (
    <Page>
      <Topbar />
      <main className="wrap">
        <Button kind="link" icon="left" onClick={() => void navigate('/oqituvchi/hisobotlar')}>Hisobotlar</Button>
        <div className="pagehead">
          <div>
            <h1 className="h1">{report ? `Hisobot: ${report.quizTitle}` : 'Hisobot'}</h1>
            {report && <p className="muted">{when(report)}</p>}
          </div>
          <div className="pagehead__acts">
            {report?.finishedAt && <Button kind="link" icon="trash" network onClick={() => setDeleting(true)}>Hisobotni o'chirish</Button>}
            <Button kind={report && !empty ? 'primary' : 'secondary'} icon="download" network busy={download.isPending} disabled={!report || empty}
              onClick={() => download.mutate()}>CSV yuklab olish</Button>
          </div>
        </div>
        {download.isError && <Toast tone="bad">Fayl yuklanmadi. {messageOf(download.error)}</Toast>}
        {report ? empty ? (
          <div className="card empty--card">
            <EmptyState icon="chart" title="Hisobot uchun javob yo'q" text="Bu o'yinda hech kim javob yubormadi. O'yinni qayta o'tkazib ko'ring.">
              <Button kind="primary" onClick={() => void navigate('/oqituvchi')}>O'yinlarim</Button>
            </EmptyState>
          </div>
        ) : <Tables report={report} view={view} onView={setView} />
          : query.isError ? (
            <EmptyState icon={missing ? 'search' : 'warn'} error title={missing ? 'Hisobot topilmadi' : 'Hisobot ochilmadi'}
              text={missing ? "Bu o'yin yo'q yoki boshqa hisobga tegishli." : `Natijalar saqlangan. ${messageOf(query.error)}`}>
              {!missing && <Button kind="primary" icon="refresh" network busy={query.isFetching} onClick={() => void query.refetch()}>Qayta urinish</Button>}
            </EmptyState>
          ) : <Loading />}
      </main>
      {deleting && (
        <DeleteDialog title="Hisobot o'chirilsinmi?" remove={remove} onClose={() => setDeleting(false)}
          text="O'quvchilarning taxallusi, kodi va ballari butunlay o'chadi. Buni qaytarib bo'lmaydi. O'yin savollari qoladi." />
      )}
    </Page>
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

function Tables({ report, view, onView }: { report: Report; view: View; onView(view: View): void }) {
  const { players, tasks } = report;
  const tabs = useRef<HTMLDivElement>(null);
  const percent = correctPercent(tasks);
  const hard = hardest(tasks);
  const onKey = (event: KeyboardEvent) => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    const next = view === 'players' ? 'tasks' : 'players';
    onView(next);
    tabs.current?.querySelector<HTMLElement>(`#tab-${next}`)?.focus();
  };
  return (
    <>
      <div className="tiles">
        <Tile value={players.length} label="o'quvchi qatnashdi" color="lime" />
        <Tile value={tasks.length} label="savol berildi" color="sky" />
        <Tile value={percent === null ? "yo'q" : `${percent}%`} label="javob to'g'ri" color="yellow" />
        {hard ? <Tile value={`${hard.index + 1}-savol`} label={`eng qiyini: ${hard.title}`} color="white" />
          : <Tile value="Hammasi" label="savollar to'liq yechildi" color="white" />}
      </div>
      <div className="tabs" role="tablist" aria-label="Hisobot turi" tabIndex={-1} ref={tabs} onKeyDown={onKey}>
        {TABS.map(([id, name]) => (
          <button key={id} type="button" role="tab" className="tab" id={`tab-${id}`} aria-selected={view === id} aria-controls="hisobot-jadvali"
            tabIndex={view === id ? 0 : -1} onClick={() => onView(id)}>{name}</button>
        ))}
      </div>
      {/* oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- keng jadval klaviatura bilan ham suriladi */}
      <div className="table-wrap" id="hisobot-jadvali" role="tabpanel" aria-labelledby={`tab-${view}`} tabIndex={0}>
        {view === 'players' ? (
          <Table key="players" caption="O'quvchilar bo'yicha natija" rows={players} columns={playerColumns(players)} rowKey={row => row.nickname} heading={1} />
        ) : (
          <Table key="tasks" caption="Savollar bo'yicha natija" rows={tasks} columns={taskColumns(tasks)} rowKey={row => String(row.index)} heading={0} />
        )}
      </div>
    </>
  );
}

function Tile({ value, label, color }: { value: ReactNode; label: string; color: string }) {
  return <div className={`card tile card--${color}`}><p className="tile__num display">{value}</p><p className="strong small">{label}</p></div>;
}

function Cell<T>({ column, row }: { column: Column<T>; row: T }) {
  const value = column.value(row);
  return column.bar ? <Percent value={Number(value)} /> : column.text?.(row) ?? value;
}

function Percent({ value }: { value: number }) {
  if (value === NONE) return "yo'q";
  return <div className="pct"><span className="pct__bar progress progress--thin" aria-hidden="true"><span className="progress__fill" style={{ width: `${value}%` }} /></span><b>{value}%</b></div>;
}

interface TableProps<T> {
  caption: string;
  rows: T[];
  columns: Column<T>[];
  /** Qator sarlavhasi bo'ladigan ustun */
  heading: number;
  rowKey(row: T): string;
}

function Table<T>({ caption, rows, columns, heading, rowKey }: TableProps<T>) {
  // Server allaqachon birinchi ustun bo'yicha tartiblab beradi.
  const [sort, setSort] = useState<Sort>({ column: 0, descending: false });
  return (
    <table className="table">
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
        {sorted(rows, columns, sort).map(row => (
          <tr key={rowKey(row)}>
            {columns.map((column, i) => i === heading
              ? <th key={column.name} scope="row"><Cell column={column} row={row} /></th>
              : <td key={column.name} className={alignment(column, i, heading)}><Cell column={column} row={row} /></td>)}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

const alignment = <T,>(column: Column<T>, index: number, heading: number) => column.numeric && !column.bar && index !== heading ? 'num' : '';
