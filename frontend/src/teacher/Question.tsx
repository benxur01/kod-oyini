import { useEffect } from 'react';
import { useServerNow } from '../game/useGame';
import { play } from '../lib/sound';
import { CodeBlock } from '../ui/Code';
import { Button } from '../ui/controls';
import { Cells, CountNumber, Notice, PinDisplay, Skeleton } from '../ui/display';
import { Spinner } from '../ui/Icon';
import { TimerBar } from '../ui/Timer';
import type { StageProps } from './GamePage';
import { PlayersButton, QuestionHead, SoundButton, Stage } from './Stage';

export function CountdownStage({ client, state }: StageProps) {
  const now = useServerNow(client, true, 100);
  const value = Math.min(3, Math.max(1, Math.ceil(((state.startsAt ?? now) - now) / 1000)));
  useEffect(() => play('tick'), [value]);
  return (
    <Stage background="sky" head={<QuestionHead state={state} />}>
      <div className="count"><h1 className="h1">Tayyorlaning</h1><CountNumber value={value} /><p className="h2">{state.title}</p></div>
    </Stage>
  );
}

const ALARM_SECONDS = 5;

export function QuestionStage({ client, state, controls, onPlayers }: StageProps) {
  const { task, host } = state;
  const grading = state.status === 'GRADING';
  const now = useServerNow(client, !grading);
  const left = Math.max(0, (state.endsAt ?? now) - now);
  const seconds = Math.ceil(left / 1000);
  useEffect(() => {
    if (!grading && seconds > 0 && seconds <= ALARM_SECONDS) play('tick');
  }, [grading, seconds]);

  const head = <QuestionHead state={state}><div className="row"><PinDisplay pin={state.pin} small /><SoundButton /></div></QuestionHead>;
  if (!task || !host) {
    return (
      <Stage background="sky" head={head}>
        <div className="stack" aria-busy="true"><h1 className="h2 row" aria-live="polite"><Spinner />Savol yuklanmoqda</h1><Skeleton width="100%" height="10rem" />
          <div className="qgrid"><div className="stack"><Skeleton width="70%" height="4rem" /><Skeleton width="100%" height="2.25rem" /><Skeleton width="60%" height="2.25rem" /></div><Skeleton width="100%" height="22rem" /></div>
        </div>
      </Stage>
    );
  }

  const { players, submitted, graded, delayed } = host;
  const foot = grading ? (
    <>
      {delayed && <div className="grow"><Notice tone="warn">Tekshiruv kechikyapti, javoblar saqlangan. Tekshirib bo'lmagan javobga 0 ball beriladi, seriya saqlanadi.</Notice></div>}
      <div className="sent card"><p className="row sent__txt" role="status"><Spinner /><span>{graded} / {submitted} tekshirildi</span></p><Cells parts={[[graded, 'c-ok']]} total={submitted} /></div>
      <PlayersButton onClick={onPlayers} />
    </>
  ) : (
    <>
      <div className="sent card"><p className="sent__txt" role="status">{submitted} / {players.length} yubordi</p><Cells parts={[[submitted, 'c-in']]} total={players.length} /></div>
      <PlayersButton onClick={onPlayers} />
      <Button kind="primary" icon="clock" network busy={controls.busy === 'stop'} onClick={() => void controls.send('stop')}>Vaqtni tugatish</Button>
    </>
  );
  return (
    <Stage background="sky" className="question" head={head} foot={foot} failure={controls.failure}>
      <TimerBar left={left} total={task.timeLimitSeconds * 1000} done={grading} />
      <div className="qgrid">
        <section className="card qcard"><h1 className="h1">{task.title}</h1><p className="qcard__text">{task.statement}</p></section>
        <section className="stack">
          <CodeBlock code={task.sampleCheck} label="Tekshiruv kodi" name="Tekshiruv kodi" />
          <div className="card expect"><p className="strong">Kutilgan natija</p><p className="expect__val mono">{task.sampleOutput}</p></div>
        </section>
      </div>
    </Stage>
  );
}
