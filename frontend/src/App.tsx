import { Component, lazy, Suspense, type ReactNode } from 'react';
import { createBrowserRouter, Route, RouterProvider, Routes } from 'react-router';
import { JoinPage } from './student/JoinPage';
import { Button } from './ui/controls';
import { EmptyState, Page } from './ui/display';

// O'quvchining PIN sahifasi yengil: muharrir, Python, o'qituvchi qismi va boshqa ochiq sahifalar faqat kerak bo'lganda yuklanadi.
const StudentGame = lazy(() => import('./student/GamePage'));
const TeacherApp = lazy(() => import('./teacher/TeacherApp'));
const DiscoverPage = lazy(() => import('./site/DiscoverPage'));
const LearnPage = lazy(() => import('./site/LearnPage'));

function Pages() {
  return (
    <CrashScreen>
      <Suspense fallback={<Page><main className="solo"><EmptyState busy title="Ochilmoqda" /></main></Page>}>
        <Routes>
          <Route path="/" element={<JoinPage />} />
          <Route path="/oyin" element={<StudentGame />} />
          <Route path="/kashf-etish" element={<DiscoverPage />} />
          <Route path="/organish" element={<LearnPage />} />
          <Route path="*" element={<TeacherApp />} />
        </Routes>
      </Suspense>
    </CrashScreen>
  );
}

// Shu turdagi router bilangina brauzerning "Orqaga" tugmasini ham to'xtatib, saqlanmagan savol haqida so'rash mumkin.
const router = createBrowserRouter([{ path: '*', element: <Pages /> }]);

export const App = () => <RouterProvider router={router} />;

/** Bo'lak yuklanmasa yoki kutilmagan xato chiqsa oq sahifa qolmaydi. Holat serverda va qurilmada saqlangan. */
class CrashScreen extends Component<{ children: ReactNode }, { failed: boolean }> {
  override state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  override render() {
    if (!this.state.failed) return this.props.children;
    return (
      <Page><main className="solo"><div className="card solo__card">
        <EmptyState icon="warn" error title="Sahifa ochilmadi" text="Internetni tekshirib, sahifani yangilang. Yozganlaringiz saqlangan.">
          <Button kind="primary" icon="refresh" block onClick={() => location.reload()}>Sahifani yangilash</Button>
        </EmptyState>
      </div></main></Page>
    );
  }
}
