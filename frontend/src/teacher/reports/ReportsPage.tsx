import { useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { messageOf } from '../../api/http';
import type { GameSummary } from '../../api/types';
import { dayText, timeText } from '../../lib/format';
import { Shell } from '../../site/Shell';
import { Button } from '../../ui/controls';
import { EmptyState, Skeleton, Toast } from '../../ui/display';
import { Menu } from '../../ui/Menu';
import { useSurface } from '../../ui/surface';
import { teacherApi } from '../api';
import { DeleteReport } from './DeleteReport';
import { saveFile } from './file';

const PAGE_SIZE = 20;

/** Tugagan o'yinlar, yangisi birinchi. */
export function ReportsPage() {
  useSurface('ish', 'calm');
  const navigate = useNavigate();
  const queries = useQueryClient();
  const [deleting, setDeleting] = useState<GameSummary | null>(null);
  const download = useMutation({ mutationFn: (gameId: string) => teacherApi.reportFile(gameId, 'players'), onSuccess: saveFile });
  const list = useInfiniteQuery({
    queryKey: ['games', 'finished'],
    queryFn: ({ pageParam }) => teacherApi.games('finished', pageParam, PAGE_SIZE),
    initialPageParam: 0,
    getNextPageParam: last => (last.page + 1) * last.size < last.total ? last.page + 1 : undefined,
    staleTime: 0,
  });
  const total = list.data?.pages[0]?.total;
  const games = list.data?.pages.flatMap(page => page.items) ?? [];
  return (
    <Shell>
      <div className="pagehead"><div>
        <h1 className="h1">Hisobotlar</h1>
        <p className="muted" role="status">{total ? `${total} ta o'yin o'tkazilgan` : list.isPending ? 'Hisobotlar yuklanmoqda' : list.isError ? "Ro'yxat ochilmadi" : "Tugagan o'yinlar shu yerda turadi"}</p>
      </div></div>
      {download.isError && <Toast tone="bad">Fayl yuklanmadi. {messageOf(download.error)}</Toast>}
      {list.isPending ? <div className="stack" aria-busy="true" aria-label="Yuklanmoqda">{[1, 2, 3, 4].map(i => <Skeleton key={i} width="100%" height="4rem" />)}</div>
        : !list.data ? (
          <EmptyState icon="warn" error title="Hisobotlar ochilmadi" text={messageOf(list.error)}>
            <Button kind="primary" icon="refresh" network onClick={() => void list.refetch()}>Qayta urinish</Button>
          </EmptyState>
        ) : !games.length ? (
          <div className="card empty--card">
            <EmptyState icon="chart" title="Hali hisobot yo'q" text="O'yinni o'quvchilar bilan o'ynang. Tugagach hisobot shu yerda chiqadi.">
              <Button kind="primary" onClick={() => void navigate('/oqituvchi')}>O'yinlarim</Button>
            </EmptyState>
          </div>
        ) : (
          <>
            <div className="table-wrap">
              <table className="table hisobotlar">
                <caption className="sr">Tugagan o'yinlar</caption>
                <thead><tr><th scope="col">Nomi</th><th scope="col">Sana</th><th scope="col" className="num">O'quvchilar</th><th scope="col" className="num">To'g'ri javoblar</th><th scope="col"><span className="sr">Amallar</span></th></tr></thead>
                <tbody>{games.map(game => (
                  <Row key={game.id} game={game} onOpen={() => void navigate(`/oqituvchi/hisobot/${game.id}`)} onDownload={() => download.mutate(game.id)} onDelete={() => setDeleting(game)} />
                ))}</tbody>
              </table>
            </div>
            {list.hasNextPage && (
              <div className="row row--center"><Button network busy={list.isFetchingNextPage} onClick={() => void list.fetchNextPage()}>Yana ko'rsatish</Button></div>
            )}
          </>
        )}
      {deleting && (
        <DeleteReport gameId={deleting.id} onDeleted={() => queries.invalidateQueries({ queryKey: ['games', 'finished'] })} onClose={() => setDeleting(null)} />
      )}
    </Shell>
  );
}

function Row({ game, onOpen, onDownload, onDelete }: { game: GameSummary; onOpen(): void; onDownload(): void; onDelete(): void }) {
  const { id, quizTitle, playerCount, correctPercent } = game;
  const at = game.startedAt ?? game.createdAt;
  return (
    <tr className="reportrow">
      <th scope="row"><Link to={`/oqituvchi/hisobot/${id}`}>{quizTitle}</Link></th>
      <td>{dayText(at)}, {timeText(at, new Date(at))}</td>
      <td className="num" data-nomi="O'quvchilar">{playerCount}</td>
      <td className="num" data-nomi="To'g'ri javoblar">{correctPercent === null ? "yo'q" : `${correctPercent}%`}</td>
      <td className="reportrow__amal">
        <Menu label={`Amallar: ${quizTitle}`} items={[
          { label: 'Ochish', icon: 'chart', onSelect: onOpen },
          { label: 'CSV yuklab olish', icon: 'download', network: true, onSelect: onDownload },
          { label: "O'chirish", icon: 'trash', danger: true, network: true, onSelect: onDelete },
        ]} />
      </td>
    </tr>
  );
}
