import { useEffect, type ReactNode } from 'react';
import type { ChoiceTask, CodeTask, IntroTask } from '../api/types';
import { useServerNow } from '../game/useGame';
import { play } from '../lib/sound';
import { countdownLeft, IntroProgress, isReading } from '../student/AnswerScreen';
import { AnswerBoard, textLevel, TimeDial, TYPE_NAMES } from '../ui/Choice';
import { CodeBlock } from '../ui/Code';
import { Button } from '../ui/controls';
import { Cells, CountNumber, Notice, Skeleton } from '../ui/display';
import { Spinner } from '../ui/Icon';
import { TimerBar } from '../ui/Timer';
import type { StageProps } from './GamePage';
import { QuestionHead, Stage, StageActions } from './Stage';

export function CountdownStage({ client, state, controls, onPlayers }: StageProps) {
  const now = useServerNow(client, true, 100);
  const { intro } = state;
  const reading = isReading(state, now);
  const value = Math.min(3, Math.max(1, Math.ceil(countdownLeft(state, now) / 1000)));
  useEffect(() => { if (!reading) play('tick'); }, [value, reading]);
  return (
    <Stage background={intro?.introSeconds === undefined ? 'sky' : 'calm'} head={<QuestionHead state={state} />} failure={controls.failure} actions={<StageActions state={state} controls={controls} onPlayers={onPlayers} />}>
      {intro && reading ? <IntroBoard intro={intro} left={Math.max(0, (state.startsAt ?? now) - now)} /> : (
        <div className="count"><h1 className="h1">Tayyorlaning</h1><CountNumber value={value} />
          <p className="h2">{intro?.introSeconds === undefined ? state.title : state.quizTitle}</p></div>
      )}
    </Stage>
  );
}

/** Test savoli: javoblardan oldin faqat matni. */
function IntroBoard({ intro, left }: { intro: IntroTask; left: number }) {
  const text = intro.statement ?? '';
  return (
    <div className="intro">
      <p className="h2">{TYPE_NAMES[intro.type]}</p>
      <h1 className={`card intro__matn intro__matn--${textLevel(text, [60, 130, 220])}`}>{text}</h1>
      <IntroProgress left={left} total={(intro.introSeconds ?? 0) * 1000} />
    </div>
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

  const head = <QuestionHead state={state} />;
  const actions = (
    <StageActions state={state} controls={controls} onPlayers={onPlayers}>
      <Button kind="primary" iconEnd="right" network busy={controls.moving === 'stop'} disabled={grading || !task} onClick={() => void controls.send('stop')}>Savolni tugatish</Button>
    </StageActions>
  );
  if (!task || !host) {
    return (
      <Stage background="sky" head={head} actions={actions}>
        <div className="stack" aria-busy="true"><h1 className="h2 row" aria-live="polite"><Spinner />Savol yuklanmoqda</h1><Skeleton width="100%" height="10rem" />
          <div className="qgrid"><div className="stack"><Skeleton width="70%" height="4rem" /><Skeleton width="100%" height="2.25rem" /><Skeleton width="60%" height="2.25rem" /></div><Skeleton width="100%" height="22rem" /></div>
        </div>
      </Stage>
    );
  }

  const { players, submitted, graded, delayed } = host;
  if (task.type !== 'CODE') {
    return (
      <Stage background="calm" className="question question--test" head={head} actions={actions} failure={controls.failure}>
        <ChoiceBoard task={task}
          time={grading ? <div className="dial" role="timer"><b className="dial__num">0</b><span className="dial__name">vaqt tugadi</span></div>
            : <TimeDial left={left} total={task.timeLimitSeconds * 1000} />}
          count={<AnswerCount submitted={submitted} players={players.length} />} />
      </Stage>
    );
  }
  const foot = (
    <>
      {grading && delayed && <div className="grow"><Notice tone="warn">Tekshiruv kechikyapti, javoblar saqlangan. Tekshirib bo'lmagan javobga 0 ball beriladi, seriya saqlanadi.</Notice></div>}
      <div className="sent card">
        {grading ? <><p className="row sent__txt" role="status"><Spinner /><span>{graded} / {submitted} tekshirildi</span></p><Cells parts={[[graded, 'c-ok']]} total={submitted} /></>
          : <><p className="sent__txt" role="status">{submitted} / {players.length} yubordi</p><Cells parts={[[submitted, 'c-in']]} total={players.length} /></>}
      </div>
    </>
  );
  return (
    <Stage background="sky" className="question" head={head} actions={actions} foot={foot} failure={controls.failure}>
      <CodeBoard task={task} time={<TimerBar left={left} total={task.timeLimitSeconds * 1000} done={grading} />} />
    </Stage>
  );
}

export function CodeBoard({ task, time }: { task: Pick<CodeTask, 'title' | 'statement' | 'sampleCheck' | 'sampleOutput'>; time: ReactNode }) {
  return (
    <>
      {time}
      <div className="qgrid">
        <section className="card qcard"><h1 className="h1">{task.title}</h1><p className="qcard__text">{task.statement}</p></section>
        <section className="stack">
          <CodeBlock code={task.sampleCheck} label="Tekshiruv kodi" name="Tekshiruv kodi" />
          <div className="card expect"><p className="strong">Kutilgan natija</p><p className="expect__val mono">{task.sampleOutput}</p></div>
        </section>
      </div>
    </>
  );
}

export function AnswerCount({ submitted, players }: { submitted: number; players: number }) {
  return (
    <div className="dial dial--son" role="status" aria-label={`${submitted} / ${players} javob berdi`}>
      <b className="dial__num">{submitted}</b><span className="dial__name">{players} tadan javob</span>
    </div>
  );
}

/** Qisqa kod kattaroq: orqa qatordan ham o'qilsin. */
export function ShownCode({ code }: { code: string }) {
  const lines = code.split('\n').length;
  return <div className={`cq__kod ${lines > 9 ? 'cq__kod--uzun' : lines > 5 ? '' : 'cq__kod--qisqa'}`}><CodeBlock code={code} label="Savoldagi kod" /></div>;
}

type Shown = Pick<ChoiceTask, 'statement' | 'codeBlock' | 'answers'>;

/** Tepada savol, chapda vaqt, o'ngda javoblar soni, pastda javoblar. Kod bo'lsa o'ng yarmi unga beriladi. Muharrirdagi "Ko'rish" ham shuni chizadi. */
export function ChoiceBoard({ task: { statement, codeBlock, answers }, time, count }: { task: Shown; time: ReactNode; count: ReactNode }) {
  return (
    <div className={`cq ${codeBlock ? 'cq--kod' : ''}`}>
      <section className="card cq__savol"><h1 className={`cq__matn cq__matn--${textLevel(statement, [60, 130, 220])}`}>{statement}</h1></section>
      <div className="cq__orta">{time}<p className="cq__maslahat" aria-hidden="true">Javobni telefonda tanlang</p>{count}</div>
      {codeBlock && <ShownCode code={codeBlock} />}
      <AnswerBoard answers={answers} />
    </div>
  );
}
