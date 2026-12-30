import { useInfiniteQuery } from '@tanstack/react-query';
import { Link, useNavigate } from 'react-router';
import { messageOf } from '../../api/http';
import type { GameSummary } from '../../api/types';
import { dayText, timeText } from '../../lib/format';
import { Button } from '../../ui/controls';
import { EmptyState, Page, Skeleton } from '../../ui/display';
import { Icon } from '../../ui/Icon';
import { useSurface } from '../../ui/surface';
import { teacherApi } from '../api';
import { Topbar } from '../Topbar';

const PAGE_SIZE = 20;

/** Tugagan o'yinlar, yangisi birinchi. */
export function ReportsPage() {
  useSurface('ish', 'calm');
  const navigate = useNavigate();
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
    <Page>
      <Topbar />
      <main className="wrap">
        <Button kind="link" icon="left" onClick={() => void navigate('/oqituvchi')}>O'yinlarim</Button>
        <div className="pagehead"><div>
          <h1 className="h1">Hisobotlar</h1>
          <p className="muted" role="status">{total ? `${total} ta o'yin o'tkazilgan` : list.isPending ? 'Hisobotlar yuklanmoqda' : list.isError ? "Ro'yxat ochilmadi" : "Tugagan o'yinlar shu yerda turadi"}</p>
        </div></div>
        {list.isPending ? <ul className="reports" aria-busy="true" aria-label="Yuklanmoqda">{[1, 2, 3, 4].map(i => <li key={i}><Skeleton width="100%" height="5rem" /></li>)}</ul>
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
              <ul className="reports">{games.map(game => <li key={game.id}><Row game={game} /></li>)}</ul>
              {list.hasNextPage && (
                <div className="row row--center"><Button network busy={list.isFetchingNextPage} onClick={() => void list.fetchNextPage()}>Yana ko'rsatish</Button></div>
              )}
            </>
          )}
      </main>
    </Page>
  );
}

function Row({ game }: { game: GameSummary }) {
  const { id, quizTitle, playerCount, total } = game;
  const at = game.startedAt ?? game.createdAt;
  return (
    <Link className="card reportrow" to={`/oqituvchi/hisobot/${id}`}>
      <Icon name="chart" /><span className="reportrow__name">{quizTitle}</span>
      <span className="reportrow__info">{dayText(at)}, {timeText(at, new Date(at))}</span>
      <span className="reportrow__info">{playerCount} o'quvchi, {total} ta savol</span>
      <Icon name="right" />
    </Link>
  );
}
