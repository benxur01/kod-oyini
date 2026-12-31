import { useQuery } from '@tanstack/react-query';
import { Button } from '../ui/controls';
import { teacherApi } from './api';
import { correctPercent, hardest } from './reports/report';

export type Next = 'leave' | 'other' | 'report' | 'again';

/** Shohsupa yonida: o'yinning qisqa yakuni va bundan keyin nima qilish. */
export function AfterGame({ gameId, busy, again, onNext }: {
  gameId: string; busy: Next | null; /** O'yin o'chirilgan bo'lsa qayta o'ynab bo'lmaydi */ again: boolean; onNext(next: Next): void;
}) {
  const report = useQuery({ queryKey: ['report', gameId], queryFn: () => teacherApi.report(gameId), staleTime: 0 });
  const percent = report.data ? correctPercent(report.data.tasks) : null;
  const hard = report.data ? hardest(report.data.tasks) : null;
  const button = (next: Next) => ({ network: true, block: true, busy: busy === next, disabled: busy !== null && busy !== next, onClick: () => onNext(next) });
  return (
    <aside className="card yakunlov" aria-label="O'yindan keyin">
      {report.data && (
        <dl className="yakunlov__son">
          {percent !== null && <div><dt>To'g'ri javoblar</dt><dd className="display">{percent}%</dd></div>}
          {hard && <div><dt>Eng qiyin savol</dt><dd>{hard.index + 1}-savol: {hard.title}</dd></div>}
        </dl>
      )}
      {again && <Button kind="primary" icon="refresh" {...button('again')}>Yana o'ynash</Button>}
      <Button icon="grid" {...button('other')}>Boshqa o'yin tanlash</Button>
      <Button icon="chart" {...button('report')}>Hisobotni ko'rish</Button>
    </aside>
  );
}
