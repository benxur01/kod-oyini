import { useState, type ReactNode } from 'react';
import type { ChoiceTask, HostReveal } from '../api/types';
import { AnswerBoard, LETTERS, textLevel } from '../ui/Choice';
import { CodeBlock } from '../ui/Code';
import { Button } from '../ui/controls';
import { Cells, EmptyState, Notice, Skeleton } from '../ui/display';
import { Icon, Spinner, type IconName } from '../ui/Icon';
import { Codes } from './Codes';
import type { StageProps } from './GamePage';
import { ShownCode } from './Question';
import { NextButton, QuestionHead, Stage, StageActions } from './Stage';

export function Reveal({ client, state, controls, onPlayers }: StageProps) {
  const [codes, setCodes] = useState(false);
  const [hidden, setHidden] = useState(false);
  const { task } = state;
  const reveal = state.host?.reveal ?? null;
  const nobody = reveal !== null && reveal.correct + reveal.partial + reveal.wrong + reveal.skipped + reveal.ungraded === 0;
  const actions = (
    <StageActions state={state} controls={controls} onPlayers={onPlayers}>
      <NextButton client={client} state={state} controls={controls}>Reytingni ochish</NextButton>
    </StageActions>
  );
  if (task && task.type !== 'CODE') {
    return (
      <Stage background="calm" className="question question--test" actions={actions} failure={controls.failure} head={<QuestionHead state={state} />}>
        <ChoiceReveal task={task} reveal={reveal} />
      </Stage>
    );
  }

  const foot = (
    <>
      {codes ? (
        <>
          <Button icon="left" onClick={() => setCodes(false)}>Natijaga qaytish</Button>
          <Button icon={hidden ? 'eye' : 'eyeoff'} aria-pressed={hidden} onClick={() => setHidden(!hidden)}>{hidden ? "Ismlarni ko'rsatish" : 'Ismlarni yashirish'}</Button>
        </>
      ) : <Button icon="code" network disabled={!reveal || nobody} onClick={() => setCodes(true)}>O'quvchilar kodi</Button>}
    </>
  );
  return (
    <Stage background="sky" className={codes ? 'stage--tight' : ''} actions={actions} foot={foot} failure={controls.failure}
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

type Stat = NonNullable<HostReveal['answers']>[number];

/** Test savoli: har javobni nechta o'quvchi tanlagani, pastda to'g'ri javoblar rangida, xatolari so'ngan holda. */
function ChoiceReveal({ task, reveal }: { task: ChoiceTask; reveal: HostReveal | null }) {
  const stats = reveal?.answers ?? null;
  const missing = reveal?.missing ?? 0;
  return (
    <div className={`cq cq--natija ${task.codeBlock ? 'cq--kod' : ''}`} aria-busy={stats === null}>
      <section className="card cq__savol"><h1 className={`cq__matn cq__matn--${textLevel(task.statement, [60, 130, 220])}`}>{task.statement}</h1></section>
      <div className="cq__orta">
        {stats ? <AnswerBars stats={stats} /> : <p className="row strong" role="status"><Spinner />Natija hisoblanmoqda</p>}
        {stats && missing > 0 && <p className="bars__jim strong">{missing} tasi javob bermadi</p>}
      </div>
      {task.codeBlock && <ShownCode code={task.codeBlock} />}
      {stats ? <AnswerBoard answers={task.answers} right={stats.map(({ correct }) => correct)} /> : <AnswerBoard answers={task.answers} />}
    </div>
  );
}

/** Ustun balandligi eng ko'p tanlangan javobga nisbatan. Son va harf har ustunda yozilgan, rang yolg'iz belgi emas. */
export function AnswerBars({ stats }: { stats: readonly Stat[] }) {
  const most = Math.max(1, ...stats.map(({ count }) => count));
  return (
    <ul className="bars" aria-label="Javoblar soni">
      {stats.map(({ text, correct, count }, i) => (
        <li key={i} className={`bars__ustun ${correct ? 'is-right' : ''}`} aria-label={`${LETTERS[i]}, ${text}: ${count} ta${correct ? ", to'g'ri javob" : ''}`}>
          <b className="bars__son">{correct && <Icon name="check" />}{count}</b>
          <span className={`bars__tana answer--${LETTERS[i]!.toLowerCase()}`} style={{ height: `${count / most * 100}%` }} />
          <span className="bars__harf">{LETTERS[i]}</span>
        </li>
      ))}
    </ul>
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
