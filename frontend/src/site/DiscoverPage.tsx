import { useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from 'react';
import { messageOf, request } from '../api/http';
import { session } from '../api/session';
import type { CatalogItem } from '../api/types';
import { byLesson } from '../lib/lessons';
import { Button } from '../ui/controls';
import { EmptyState, Page, Skeleton } from '../ui/display';
import { OnlineContext, useSurface } from '../ui/surface';
import { useBrowserOnline } from '../ui/useBrowserOnline';
import { Shell } from './Shell';
import { Topbar } from './Topbar';

/** Tayyor savollarning nomlari, hammaga ochiq. Shart va kod yo'q: o'quvchi savolni o'yindan oldin bilib olmaydi. */
export default function DiscoverPage() {
  useSurface('ish', 'calm');
  const online = useBrowserOnline();
  const [items, setItems] = useState<CatalogItem[] | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [attempt, setAttempt] = useState(0);
  const lessons = useMemo(() => byLesson(items ?? []), [items]);

  useEffect(() => {
    const leaving = new AbortController();
    request<CatalogItem[]>('GET', '/api/library/catalog', { signal: leaving.signal })
      .then(setItems, (reason: unknown) => { if (!leaving.signal.aborted) setError(reason); });
    return () => leaving.abort();
  }, [attempt]);

  return (
    <OnlineContext value={online}>
      <Frame>
        <div className="pagehead"><div className="stack-s">
          <h1 className="h1">Kashf etish</h1>
          <p className="muted" role="status">
            {items ? `${lessons.length} ta dars bo'yicha ${items.length} ta tayyor savol. O'qituvchi ulardan o'yin tuzadi.`
              : error === null ? 'Savollar yuklanmoqda' : "Ro'yxat ochilmadi"}
          </p>
        </div></div>
        {items ? (
          <ul className="lessons">
            {lessons.map(lesson => (
              <li key={lesson.number} className="card lesson">
                <p className="small strong">{lesson.number}-dars</p>
                <h2 className="h2 lesson__title">{lesson.title}</h2>
                <ol className="lesson__tasks">{lesson.tasks.map(task => <li key={task.id}>{task.title}</li>)}</ol>
              </li>
            ))}
          </ul>
        ) : error !== null ? (
          <EmptyState icon="warn" error title="Savollar ochilmadi" text={messageOf(error)}>
            <Button kind="primary" icon="refresh" network onClick={() => { setError(null); setAttempt(attempt + 1); }}>Qayta urinish</Button>
          </EmptyState>
        ) : (
          <ul className="lessons" aria-busy="true" aria-label="Yuklanmoqda">
            {Array.from({ length: 6 }, (_, i) => <li key={i}><Skeleton width="100%" height="15rem" /></li>)}
          </ul>
        )}
      </Frame>
    </OnlineContext>
  );
}

/** Kirgan o'qituvchi o'z sahifalari orasida yuradi, mehmon esa sayt menyusi bilan. */
function Frame({ children }: { children: ReactNode }) {
  const signedIn = useSyncExternalStore(session.subscribe, session.seemsSignedIn);
  return signedIn ? <Shell>{children}</Shell> : <Page><Topbar /><main className="wrap">{children}</main></Page>;
}
