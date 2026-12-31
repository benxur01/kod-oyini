import { useNavigate } from 'react-router';
import { Button } from '../ui/controls';
import { EmptyState, Page } from '../ui/display';
import { OnlineContext, useSurface } from '../ui/surface';
import { useBrowserOnline } from '../ui/useBrowserOnline';
import { Topbar } from './Topbar';

/** Mustaqil mashq hali yo'q: sahifa buni ochiq aytadi. */
export default function LearnPage() {
  useSurface('ish', 'calm');
  const online = useBrowserOnline();
  const navigate = useNavigate();
  return (
    <OnlineContext value={online}><Page>
      <Topbar />
      <main className="wrap">
        <div className="pagehead"><h1 className="h1">O'rganish</h1></div>
        <div className="card empty--card">
          <EmptyState icon="clock" title="Tez orada" text="Bu yerda o'quvchilar darsdan tashqari o'zi mashq qiladigan bo'ladi. Bo'lim hali tayyor emas.">
            <Button kind="primary" icon="left" onClick={() => void navigate('/')}>Bosh sahifa</Button>
          </EmptyState>
        </div>
      </main>
    </Page></OnlineContext>
  );
}
