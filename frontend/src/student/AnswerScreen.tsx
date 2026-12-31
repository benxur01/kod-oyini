import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { ChoiceTask, IntroTask } from '../api/types';
import type { GameClient } from '../game/client';
import type { GameState, Me } from '../game/model';
import { useServerNow } from '../game/useGame';
import { number } from '../lib/format';
import { AnswerFace, answerClass, LETTERS, longest, PointsSticker, SHORT_TYPES, textLevel, TYPE_NAMES } from '../ui/Choice';
import { CodeBlock } from '../ui/Code';
import { Page } from '../ui/display';
import { Icon } from '../ui/Icon';
import { LAST_SECONDS, TimerRing } from '../ui/Timer';
import { useSurface } from '../ui/surface';

/** Shuncha belgigacha javoblar 2x2 turadi, uzunrog'i ustma-ust. */
const SHORT_ANSWER = 18;

interface AnswerScreenProps {
  client: GameClient;
  state: GameState;
  me: Me;
  task: ChoiceTask;
  onAnswer(index: number): void;
}

/** Test savoli: bitta bosish javobni yuboradi, tasdiq so'ralmaydi. */
export function AnswerScreen({ client, state, me, task, onAnswer }: AnswerScreenProps) {
  useSurface('telefon', 'calm');
  const now = useServerNow(client, true);
  // Birinchi bosishdan keyin tugmalar shu zahoti yopiladi, keyingi chizishni kutmaydi.
  const [chosen, setChosen] = useState<number | null>(null);
  const left = Math.max(0, (state.endsAt ?? now) - now);
  return (
    <Page className="student tanlov" banner="Internet uzildi. Javobingiz saqlanadi">
      <AnswerView index={state.index} total={state.total} nickname={me.nickname} score={me.score} task={task} left={left} chosen={chosen}
        onAnswer={index => {
          if (chosen !== null) return;
          setChosen(index);
          onAnswer(index);
        }} />
    </Page>
  );
}

/** Ekranning o'zi: muharrirdagi "Ko'rish" ham shuni chizadi. */
export function AnswerView({ index, total, nickname, score, task, left, chosen, onAnswer }: {
  index: number; total: number; nickname: string; score: number; task: Pick<ChoiceTask, 'type' | 'points' | 'statement' | 'codeBlock' | 'answers' | 'timeLimitSeconds' | 'textHidden'>;
  left: number; chosen: number | null; onAnswer(index: number): void;
}) {
  const { textHidden = false } = task;
  const wide = longest(task.answers).length > SHORT_ANSWER;
  return (
    <>
      <header className="codehead"><div className="codehead__in">
        <p className="codehead__n"><b>{index + 1} / {total}</b><span className="sr"> savol</span></p>
        <p className="codehead__score">{SHORT_TYPES[task.type]}</p>
        <TimerRing left={left} total={task.timeLimitSeconds * 1000} />
      </div></header>
      <p className="sr" role="status">{left > 0 && left <= LAST_SECONDS ? '10 soniya qoldi' : ''}</p>
      <main className="tanlov__main">
        <Scrollable tall={task.codeBlock !== ''}>
          <PointsSticker mode={task.points} />
          {textHidden ? <LookUp /> : <h1 className={`tanlov__matn tanlov__matn--${textLevel(task.statement, [60, 130, 220])}`}>{task.statement}</h1>}
          {task.codeBlock && <CodeBlock code={task.codeBlock} label="Savoldagi kod" />}
        </Scrollable>
        <div className={`tanlov__javoblar ${textHidden ? 'tanlov__javoblar--harf' : wide ? 'tanlov__javoblar--uzun' : ''}`} role="group" aria-label="Javoblar">
          {task.answers.map((text, i) => (
            <button key={i} type="button" className={answerClass(i)} aria-label={textHidden ? `${LETTERS[i]} javobi` : undefined} aria-pressed={chosen === i} disabled={chosen !== null && chosen !== i} onClick={() => onAnswer(i)}>
              <AnswerFace index={i} text={text} />
            </button>
          ))}
        </div>
      </main>
      <footer className="tanlov__tag"><b>{nickname}</b><span>{number(score)} ball</span></footer>
    </>
  );
}

/** Matn telefonga yuborilmagan: savol va javoblar proyektorda. */
const LookUp = () => <h1 className="tanlov__matn tanlov__matn--1">Savol proyektorda</h1>;

/** Uzun savol va kod o'z ichida aylanadi. Pastda davomi borligi yozib turiladi, aks holda kod borligi bilinmaydi. */
function Scrollable({ tall, children }: { tall: boolean; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const [more, setMore] = useState(false);
  const measure = () => {
    const { scrollTop = 0, clientHeight = 0, scrollHeight = 0 } = box.current ?? {};
    setMore(scrollHeight - clientHeight - scrollTop > 8);
  };
  useEffect(() => {
    if (!box.current || typeof ResizeObserver === 'undefined') return;
    const watcher = new ResizeObserver(measure);
    [box.current, ...box.current.children].forEach(element => watcher.observe(element));
    return () => watcher.disconnect();
  }, []);
  return (
    <div className={`tanlov__joy ${tall ? 'tanlov__joy--kod' : ''}`}>
      <div ref={box} className="tanlov__savol" onScroll={measure}>{children}</div>
      {more && (
        <button type="button" className="tanlov__yana" onClick={() => box.current?.scrollBy({ top: box.current.clientHeight * 0.8, behavior: 'smooth' })}>
          Davomi pastda<Icon name="down" />
        </button>
      )}
    </div>
  );
}

/** Savol matni yolg'iz: javoblar bir necha soniyadan keyin chiqadi. */
export function Intro({ client, state, intro }: { client: GameClient; state: GameState; intro: IntroTask }) {
  useSurface('telefon', 'calm');
  const now = useServerNow(client, true, 100);
  const total = (intro.introSeconds ?? 0) * 1000;
  const left = Math.max(0, (state.startsAt ?? now) - now);
  return (
    <Page className="student tanlov">
      <main className="tanlov__kirish">
        <p className="row row--center"><span className="codehead__n"><b>{state.index + 1} / {state.total}</b></span><b>{TYPE_NAMES[intro.type]}</b></p>
        <PointsSticker mode={intro.points} />
        {intro.textHidden ? <LookUp /> : <h1 className={`card tanlov__matn tanlov__matn--${textLevel(intro.statement ?? '', [60, 130, 220])}`}>{intro.statement}</h1>}
        <IntroProgress left={left} total={total} />
      </main>
    </Page>
  );
}

/** Javoblar chiqquncha to'ladigan chiziq. */
export function IntroProgress({ left, total }: { left: number; total: number }) {
  const percent = total ? Math.min(100, Math.max(0, 100 - left / total * 100)) : 0;
  return (
    <div className="intro__vaqt">
      <span className="progress" aria-hidden="true"><span className="progress__fill" style={{ width: `${percent}%` }} /></span>
      <p className="strong">Savolni o'qing, javoblar hozir chiqadi</p>
    </div>
  );
}

/** Matn ko'rsatiladigan payt keldimi: 1-savoldan oldin avval 3-2-1 sanaladi. */
export const isReading = ({ startsAt, intro }: GameState, now: number): boolean =>
  intro?.introSeconds !== undefined && startsAt !== null && startsAt - now <= intro.introSeconds * 1000;

/** Matngacha qolgan vaqt: 3-2-1 shundan sanaladi. Kod savolida savol ochilguncha. */
export const countdownLeft = ({ startsAt, intro }: GameState, now: number): number => (startsAt ?? now) - (intro?.introSeconds ?? 0) * 1000 - now;
