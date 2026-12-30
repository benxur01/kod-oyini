import { useQuery } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
import { messageOf } from '../api/http';
import type { HostReveal, SubmissionItem } from '../api/types';
import { CodeBlock } from '../ui/Code';
import { Button } from '../ui/controls';
import { Badge, Cells, EmptyState, Notice, Skeleton } from '../ui/display';
import { Icon, Spinner, type IconName } from '../ui/Icon';
import { teacherApi } from './api';
import type { StageProps } from './GamePage';
import { PlayersButton, QuestionHead, Stage } from './Stage';

export function Reveal({ state, controls, onPlayers }: StageProps) {
  const [codes, setCodes] = useState(false);
  const [hidden, setHidden] = useState(false);
  const { task } = state;
  const reveal = state.host?.reveal ?? null;
  const nobody = reveal !== null && reveal.correct + reveal.partial + reveal.wrong + reveal.skipped + reveal.ungraded === 0;

  const foot = (
    <>
      {codes ? (
        <>
          <Button icon="left" onClick={() => setCodes(false)}>Natijaga qaytish</Button>
          <Button icon={hidden ? 'eye' : 'eyeoff'} aria-pressed={hidden} onClick={() => setHidden(!hidden)}>{hidden ? "Ismlarni ko'rsatish" : 'Ismlarni yashirish'}</Button>
        </>
      ) : <Button icon="code" network disabled={!reveal || nobody} onClick={() => setCodes(true)}>O'quvchilar kodi</Button>}
      <PlayersButton onClick={onPlayers} />
      <div className="stage__cta">
        <Button kind="primary" big iconEnd="right" network busy={controls.busy === 'next'} onClick={() => void controls.send('next')}>Reytingni ochish</Button>
      </div>
    </>
  );
  return (
    <Stage background="sky" className={codes ? 'stage--tight' : ''} foot={foot} failure={controls.failure}
      head={<QuestionHead state={state}><h1 className="h2">{state.title}: natija</h1></QuestionHead>}>
      {codes && task ? <Codes gameId={state.gameId} taskId={task.id} hidden={hidden} /> : (
        <div className="rgrid" aria-busy={reveal === null}>
          {reveal === null ? (
            <section className="card stats"><p className="row strong" role="status"><Spinner />Natija hisoblanmoqda</p>
              {[1, 2, 3].map(i => <div key={i} className="stack"><Skeleton width="50%" height="3.5rem" /><Skeleton width="100%" height="3rem" /></div>)}
            </section>
          ) : nobody ? (
            <section className="card stats"><EmptyState icon="users" title="Hech kim javob yubormadi" text="Yechimni birga ko'rib chiqing, keyin davom eting." /></section>
          ) : <Stats reveal={reveal} />}
          <section>{reveal?.solution ? <CodeBlock code={reveal.solution} label="Namuna yechim" name="Namuna yechim" /> : null}</section>
        </div>
      )}
    </Stage>
  );
}

function Stats({ reveal }: { reveal: HostReveal }) {
  const { correct, partial, wrong, skipped, missing, ungraded } = reveal;
  const total = correct + partial + wrong + skipped + missing + ungraded;
  return (
    <section className="card stats" aria-label={`${total} o'quvchining javoblari`}>
      <StatBar name="To'g'ri" count={correct} icon="check" tone="ok" total={total} parts={[[correct, 'c-ok']]} />
      <StatBar name="Xato" count={wrong + partial} icon="x" tone="bad" total={total} parts={[[wrong, 'c-bad'], [partial, 'c-part']]}
        note={partial > 0 && `${partial} tasi qisman to'g'ri (sariq)`} />
      <StatBar name="O'tkazib yubordi" count={skipped + missing} icon="skip" tone="skip" total={total} parts={[[skipped + missing, 'c-skip']]}
        note={missing > 0 && `${missing} tasi javob yubormadi`} />
      {ungraded > 0 && <Notice>{ungraded} ta javobni tekshirib bo'lmadi: 0 ball berildi, seriyasi saqlandi.</Notice>}
      <p className="small strong">Har katak bitta o'quvchi, jami {total} ta</p>
    </section>
  );
}

function StatBar({ name, count, icon, tone, total, parts, note }: {
  name: string; count: number; icon: IconName; tone: string; total: number; parts: [number, string][]; note?: ReactNode;
}) {
  return (
    <div className="statbar">
      <div className="statbar__top"><span className={`statbar__icon tone-${tone}`}><Icon name={icon} /></span>
        <div><p className="statbar__label">{name}</p>{note && <p className="statbar__note">{note}</p>}</div><p className="statbar__num">{count}</p></div>
      <Cells parts={parts} total={total} />
    </div>
  );
}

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

function Codes({ gameId, taskId, hidden }: { gameId: string; taskId: string; hidden: boolean }) {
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
