import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { messageOf } from '../api/http';
import type { SubmissionItem } from '../api/types';
import { CodeBlock } from '../ui/Code';
import { Button } from '../ui/controls';
import { Badge, EmptyState } from '../ui/display';
import { teacherApi } from './api';

function badgeOf({ status, passed, total }: SubmissionItem) {
  switch (status) {
    case 'CORRECT': return <Badge tone="ok" icon="check">{passed} / {total}</Badge>;
    case 'PARTIAL': return <Badge tone="part" icon="half">{passed} / {total}</Badge>;
    case 'WRONG': return <Badge tone="bad" icon="x">{passed} / {total}</Badge>;
    case 'SKIPPED': return <Badge tone="sky" icon="skip">O'tkazdi</Badge>;
    case 'PENDING':
    case 'UNGRADED': return <Badge icon="info">Tekshirilmadi</Badge>;
  }
}

function noteOf({ status, passed, total }: SubmissionItem): string {
  switch (status) {
    case 'CORRECT': return "Hamma testdan o'tdi.";
    case 'PARTIAL': return `${total} testdan ${passed} tasidan o'tdi.`;
    case 'WRONG': return "Birorta testdan o'tmadi.";
    case 'SKIPPED': return "Savolni o'tkazib yubordi.";
    case 'PENDING':
    case 'UNGRADED': return "Serverda tekshirib bo'lmadi: 0 ball berildi, seriyasi saqlandi.";
  }
}

/** Yuborilgan kodlar: chapda o'quvchilar, o'ngda tanlangan kod. `hidden`: ismlar o'rniga raqam. */
export function Codes({ gameId, taskId, hidden }: { gameId: string; taskId: string; hidden: boolean }) {
  const query = useQuery({ queryKey: ['submissions', gameId, taskId], queryFn: () => teacherApi.submissions(gameId, taskId), staleTime: Infinity });
  const [chosen, setChosen] = useState(0);
  if (query.isPending) return <EmptyState busy title="Kodlar yuklanmoqda" />;
  if (query.isError) {
    return (
      <EmptyState icon="warn" error title="Kodlar ochilmadi" text={messageOf(query.error)}>
        <Button kind="primary" icon="refresh" network onClick={() => void query.refetch()}>Qayta urinish</Button>
      </EmptyState>
    );
  }
  const { submissions } = query.data;
  if (!submissions.length) return <p className="strong">Hech kim kod yubormadi.</p>;
  const current = submissions[chosen];
  const nameOf = (item: SubmissionItem, i: number) => hidden ? `${i + 1}-o'quvchi` : item.nickname;
  return (
    <div className="codes">
      <ul className="codes__list">
        {submissions.map((item, i) => (
          <li key={item.playerId}>
            <button type="button" className="who" aria-current={i === chosen || undefined} onClick={() => setChosen(i)}>
              <span className="who__name">{nameOf(item, i)}</span>{badgeOf(item)}
            </button>
          </li>
        ))}
      </ul>
      {current && (
        <section className="codes__view" aria-live="polite">
          <div className="row row--between"><h2 className="h2">{nameOf(current, chosen)}</h2>{badgeOf(current)}</div>
          {current.code !== null && <CodeBlock code={current.code} label={`${nameOf(current, chosen)} kodi`} />}
          <p className="strong">{noteOf(current)}</p>
        </section>
      )}
    </div>
  );
}
