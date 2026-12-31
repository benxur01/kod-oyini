import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { Navigate, Outlet, Route, Routes, useLocation, useMatch, useParams } from 'react-router';
import { isTransient } from '../api/http';
import { session, useTeacher } from '../api/session';
import { Shell } from '../site/Shell';
import { Button } from '../ui/controls';
import { EmptyState, Page } from '../ui/display';
import { OnlineContext, useSurface } from '../ui/surface';
import { useBrowserOnline } from '../ui/useBrowserOnline';
import { ForgotPage, LoginPage, RegisterPage, ResetPage } from './auth';
import { GamePage } from './GamePage';
import { LibraryPage } from './LibraryPage';
import { EditorRoute } from './quiz/EditorPage';
import { QuizPage } from './QuizPage';
import { ReportPage } from './reports/ReportPage';
import { ReportsPage } from './reports/ReportsPage';

const queries = new QueryClient({
  defaultOptions: { queries: { retry: (count, error) => isTransient(error) && count < 2, staleTime: 10_000 } },
});

// Bir brauzerda boshqa o'qituvchi kirsa, oldingisining ro'yxati ko'rinib qolmasin.
session.subscribe(() => { if (session.getTeacher() === null) queries.clear(); });

/** O'qituvchi qismi alohida bo'lak: o'quvchi telefoni uni yuklamaydi. */
export default function TeacherApp() {
  const online = useBrowserOnline();
  return (
    <QueryClientProvider client={queries}>
      <OnlineContext value={online}>
        <Routes>
          <Route path="/oqituvchi/kirish" element={<LoginPage />} />
          <Route path="/oqituvchi/royxat" element={<RegisterPage />} />
          <Route path="/oqituvchi/parol" element={<ForgotPage />} />
          <Route path="/parol-tiklash" element={<ResetPage />} />
          <Route element={<SignedIn />}>
            <Route path="/oqituvchi/yangi?" element={<LibraryPage />} />
            <Route path="/oqituvchi/oyinlar/:quizId" element={<QuizRoute />} />
            <Route path="/oqituvchi/muharrir/:quizId" element={<EditorRoute />} />
            <Route path="/oqituvchi/oyin/:gameId" element={<GameRoute />} />
            <Route path="/oqituvchi/hisobotlar" element={<ReportsPage />} />
            <Route path="/oqituvchi/hisobot/:gameId" element={<ReportPage />} />
          </Route>
          <Route path="*" element={<Navigate to="/oqituvchi" replace />} />
        </Routes>
      </OnlineContext>
    </QueryClientProvider>
  );
}

function QuizRoute() {
  const { quizId = '' } = useParams();
  return <QuizPage key={quizId} quizId={quizId} />;
}

function GameRoute() {
  const { gameId = '' } = useParams();
  return <GamePage key={gameId} gameId={gameId} />;
}

/** Sahifa yangilanganda sessiya cookie dan tiklanadi; tiklanmasa kirish sahifasi, keyin yana shu yerga qaytadi. */
function SignedIn() {
  const teacher = useTeacher();
  const location = useLocation();
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (teacher !== undefined) return;
    let active = true;
    session.restore().catch(() => { if (active) setFailed(true); });
    return () => { active = false; };
  }, [teacher, attempt]);

  if (teacher) return <Outlet />;
  if (teacher === null) return <Navigate to="/oqituvchi/kirish" replace state={{ from: location.pathname }} />;
  return <Restoring failed={failed} onRetry={() => { setFailed(false); setAttempt(attempt + 1); }} />;
}

function Restoring({ failed, onRetry }: { failed: boolean; onRetry(): void }) {
  useSurface('ish', 'calm');
  // O'yin va muharrir butun ekranni egallaydi, ularda bo'limlar yo'q.
  const game = useMatch('/oqituvchi/oyin/:gameId');
  const editor = useMatch('/oqituvchi/muharrir/:quizId');
  const state = failed ? (
    <EmptyState icon="warn" error title="Sahifa ochilmadi" text="Server javob bermadi. Biroz kutib, qayta urining.">
      <Button kind="primary" icon="refresh" network onClick={onRetry}>Qayta urinish</Button>
    </EmptyState>
  ) : <EmptyState busy title="Ochilmoqda" />;
  return game || editor ? <Page><main className="wrap">{state}</main></Page> : <Shell>{state}</Shell>;
}
