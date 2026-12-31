import { useEffect, useState } from 'react';
import type { AnswerStatus, PodiumResult, RoundResult } from '../api/types';
import type { GameClient } from '../game/client';
import type { GameState, Me } from '../game/model';
import { useServerNow } from '../game/useGame';
import { number } from '../lib/format';
import { python, usePythonStatus } from '../python/python';
import { Button } from '../ui/controls';
import { Confetti, CountNumber, EmptyState, Notice, points, RankMove, Sticker } from '../ui/display';
import { answerLabel, PointsSticker } from '../ui/Choice';
import { Icon, Spinner, type IconName } from '../ui/Icon';
import { useOnline, type Background } from '../ui/surface';
import { countdownLeft, Intro, isReading } from './AnswerScreen';
import { Decoration, Solo } from './Solo';
import type { Answer } from './storage';

export function Waiting({ nickname, hasCode, late = false }: { nickname: string; hasCode: boolean; late?: boolean }) {
  const status = usePythonStatus();
  return (
    <Solo background="lime">
      <Decoration />
      <p className="h2">Kirdingiz!</p><p className="nametag display">{nickname}</p>
      <div className="card solo__card">
        <h1 className="h2">{late ? 'Keyingi savolni kuting' : "O'qituvchi boshlashini kuting"}</h1>
        <p>{late ? "O'yin ketmoqda. Keyingi savol o'zi ochiladi." : "Taxallusingizni proyektordan toping. O'yin o'zi ochiladi."}</p>
        {!hasCode ? null : status === 'ready' ? <Notice tone="ok">Python tayyor</Notice>
          : status === 'failed' ? <Notice tone="warn">Python yuklanmadi, lekin o'ynay olasiz. Kodingizni server tekshiradi.</Notice>
            : <div className="notice" role="status"><Spinner /><span>Python yuklanmoqda. Bu 10 soniyacha vaqt oladi.</span></div>}
        {hasCode && status === 'failed' && <Button icon="refresh" block network onClick={() => python.start()}>Pythonni qayta yuklash</Button>}
      </div>
    </Solo>
  );
}

export function Countdown({ client, state }: { client: GameClient; state: GameState }) {
  const now = useServerNow(client, true, 100);
  const { intro } = state;
  if (intro && isReading(state, now)) return <Intro client={client} state={state} intro={intro} />;
  const value = Math.min(3, Math.max(1, Math.ceil(countdownLeft(state, now) / 1000)));
  return (
    <Solo background="sky">
      <Sticker color="yellow" className="tilt-l">{state.index + 1}-savol / {state.total}</Sticker>
      <h1 className="h1">Tayyorlaning</h1><CountNumber value={value} />
      {/* Test savolining matni 3-2-1 dan keyin o'z ekranida chiqadi */}
      <p className="h2">{intro?.introSeconds === undefined ? state.title : state.quizTitle}</p>
      {intro && <PointsSticker mode={intro.points} />}
    </Solo>
  );
}

const DELAYED_AFTER = 10_000;

/** Javob ketdi (yoki savol yopildi), natija kutilmoqda. */
export function Sent({ state, me, answer }: { state: GameState; me: Me; answer: Answer | null }) {
  const online = useOnline();
  const grading = state.status === 'GRADING';
  const [delayed, setDelayed] = useState(false);
  useEffect(() => {
    if (!grading) return;
    const timer = setTimeout(() => setDelayed(true), DELAYED_AFTER);
    return () => clearTimeout(timer);
  }, [grading]);

  const [icon, title, text, color] = sentText({ online, grading, delayed, submitted: me.submitted, answer, choice: state.task !== null && state.task.type !== 'CODE' });
  return (
    <Solo background="sky">
      <div className="bigicon" style={{ background: `var(${color})` }}>{icon ? <Icon name={icon} /> : <Spinner />}</div>
      <h1 className="h1" aria-live="polite">{title}</h1><p className="lead">{text}</p>
      <div className="card solo__card solo__card--row"><span>{answer?.choice !== undefined && state.task?.type !== 'CODE' && state.task ? <>Javobingiz: <b>{answerLabel(answer.choice, state.task.answers[answer.choice] ?? '')}</b></>
        : `${state.index + 1}-savol${state.title && `: ${state.title}`}`}</span><b>{points(me.score)}</b></div>
    </Solo>
  );
}

type SentText = [icon: IconName | null, title: string, text: string, color: string];

/** @param choice test savoli: yozilgan kod ham, tekshiruvchi ham yo'q */
export function sentText({ online, grading, delayed, submitted, answer, choice = false }:
  { online: boolean; grading: boolean; delayed: boolean; submitted: boolean; answer: Answer | null; choice?: boolean }): SentText {
  const saved = choice ? 'Javobingiz saqlangan.' : 'Kodingiz saqlangan.';
  const delivered = submitted || answer?.status === 'delivered';
  if (!delivered) {
    if (answer?.status === 'pending') {
      return online ? [null, 'Javob yuborilmoqda', `${saved} Shu sahifada kuting.`, '--white']
        : ['offline', 'Javob hali yuborilmadi', `${saved} Internet qaytganda o'zi yuboriladi.`, '--yellow'];
    }
    return ['clock', 'Vaqt tugadi', answer ? 'Javobingiz vaqtida yetib bormadi. Natijani kuting.'
      : choice ? 'Javob tanlanmadi. Natijani kuting.' : 'Kod yozilmagani uchun javob yuborilmadi. Natijani kuting.', '--yellow'];
  }
  if (!online) return ['offline', 'Natija kutilmoqda', "Javobingiz serverda. Internet qaytganda natija o'zi ochiladi.", '--white'];
  if (!grading) return ['check', 'Javob yuborildi', 'Vaqt tugashini kuting. Natija hammaga birga ochiladi.', '--ok'];
  if (choice) return ['check', 'Javob yuborildi', 'Natija hozir ochiladi.', '--ok'];
  if (delayed) return ['warn', 'Tekshiruv kechikyapti', "Kodingiz saqlangan. Shu sahifada kuting. Tekshirib bo'lmasa, seriyangiz saqlanadi.", '--yellow'];
  if (answer?.auto) return ['clock', 'Vaqt tugadi', "Yozgan kodingiz o'zi yuborildi. Natijani kuting.", '--yellow'];
  return [null, 'Kod tekshirilmoqda', 'Server kodingizni testlarda sinamoqda.', '--white'];
}

interface ResultLook {
  background: Background;
  icon: IconName;
  word: string;
  tip?: string;
}

const LOOKS: Record<Exclude<AnswerStatus, 'PENDING'>, ResultLook> = {
  CORRECT: { background: 'ok', icon: 'check', word: "To'g'ri!" },
  PARTIAL: { background: 'yellow', icon: 'half', word: "Qisman to'g'ri", tip: "Ba'zi testlardan o'tmadi. Yechim proyektorda, solishtirib ko'ring." },
  WRONG: { background: 'bad', icon: 'x', word: 'Xato', tip: "Yechim proyektorda. Solishtirib ko'ring." },
  SKIPPED: { background: 'sky', icon: 'skip', word: "O'tkazib yubordingiz", tip: "Yechim proyektorda. Keyingi savolda urinib ko'ring." },
  MISSING: { background: 'calm', icon: 'clock', word: "Javob yo'q", tip: 'Kod yozilmagani uchun yuborilmadi. Keyingi savolda tezroq boshlang.' },
  UNGRADED: { background: 'calm', icon: 'info', word: "Tekshirib bo'lmadi", tip: "Bu savolga ball berilmadi, lekin bu sizning xatoyingiz emas. Keyingi savolda davom eting." },
};

/** Savol natijasi. `answer`: javob yozilgan, lekin yetib bormagan bo'lsa buni aytish uchun. */
export function Result({ round, me, answer }: { round: RoundResult; me: Me; answer: Answer | null }) {
  const status = round.status === 'PENDING' ? 'UNGRADED' : round.status;
  const { background, icon, word, tip } = LOOKS[status];
  const { correctAnswers, pointsMode } = round;
  const free = pointsMode === 'NONE';
  const rows: [string, string][] = status === 'CORRECT'
    ? free ? [] : [[pointsMode === 'DOUBLE' ? 'Tezlik uchun, 2 baravar' : 'Tezlik uchun', number(round.basePoints)],
      ...(round.streakBonus > 0 ? [[`Ketma-ket ${round.streak} ta uchun`, number(round.streakBonus)] as [string, string]] : [])]
    : !correctAnswers && (status === 'PARTIAL' || status === 'WRONG') ? [["O'tgan testlar", `${round.passed} / ${round.total}`]] : [];
  const lost = status === 'MISSING' && answer !== null;
  // Test savolida maslahat o'rniga to'g'ri javobning o'zi yoziladi.
  const advice = lost ? 'Javobingiz vaqtida yetib bormadi. Internetni tekshirib oling.'
    : !correctAnswers ? tip : status === 'MISSING' ? 'Vaqt ichida javob tanlanmadi.' : undefined;
  return (
    <Solo background={background} className="result">
      <div className="bigicon"><Icon name={icon} /></div>
      <h1 className="result__word display" aria-live="polite">{word}</h1>
      <p className="result__score display tilt-l">
        {status === 'UNGRADED' || (free && status !== 'MISSING') ? <small>{free ? 'Ballsiz savol' : 'Seriyangiz saqlandi'}</small>
          : <>{round.points > 0 ? `+${number(round.points)}` : '0'} <small>ball</small></>}
      </p>
      {correctAnswers && <CorrectAnswers round={round} answers={correctAnswers} />}
      {rows.length > 0 && <dl className="card solo__card breakdown">{rows.map(([name, value]) => <div key={name}><dt>{name}</dt><dd>{value}</dd></div>)}</dl>}
      {advice && <p className="strong result__tip">{advice}</p>}
      {(status === 'CORRECT' || status === 'PARTIAL' || correctAnswers) && (
        <div className="card solo__card myrank">
          <p className="myrank__top"><b className="display">{round.rank}-o'rin</b><RankMove by={round.rankChange} /></p>
          <p>{me.nickname}, jami <b>{number(round.score)}</b> ball</p>
          <p className="strong">{distance(round, 'ball qoldi')}</p>
        </div>
      )}
    </Solo>
  );
}

function CorrectAnswers({ round: { answer, status }, answers }: { round: RoundResult; answers: NonNullable<RoundResult['correctAnswers']> }) {
  // To'g'ri topgan o'quvchiga o'z javobi, boshqalarga hamma to'g'ri javoblar.
  const shown = status === 'CORRECT' ? answers.filter(({ index }) => index === answer) : answers;
  return (
    <div className="card solo__card togri">
      <p className="small strong">{status === 'CORRECT' ? 'Javobingiz' : shown.length > 1 ? "To'g'ri javoblar" : "To'g'ri javob"}</p>
      {shown.map(({ index, text }) => <p key={index} className="togri__javob">{answerLabel(index, text)}</p>)}
    </div>
  );
}

function distance({ rank, pointsToNext }: { rank: number; pointsToNext: number | null }, ending: string): string {
  if (pointsToNext === null) return "Siz birinchi o'rindasiz";
  return pointsToNext === 0 ? `${rank - 1}-o'rin bilan ballar teng` : `${rank - 1}-o'ringa ${number(pointsToNext)} ${ending}`;
}

/** O'tkazib yuborilgan zahoti: natija hali ochilmagan, lekin nima bo'lgani ma'lum. */
export function Skipped() {
  return (
    <Solo background="sky" className="result">
      <div className="bigicon"><Icon name="skip" /></div>
      <h1 className="result__word display" aria-live="polite">O'tkazib yubordingiz</h1>
      <p className="result__score display tilt-l">0 <small>ball</small></p>
      <p className="strong result__tip">Yechim vaqt tugagach proyektorda chiqadi. Keyingi savolda urinib ko'ring.</p>
    </Solo>
  );
}

/** REVEAL keldi, shaxsiy natija hali yo'q. Savol yopilgandan keyin kirgan o'quvchida u umuman bo'lmaydi. */
export function ResultPending({ client, me, hasCode }: { client: GameClient; me: Me; hasCode: boolean }) {
  const online = useOnline();
  const [late, setLate] = useState(false);
  useEffect(() => {
    let active = true;
    const timer = setTimeout(() => {
      void client.refresh().then(() => { if (active) setLate(true); });
    }, 1_500);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [client]);
  if (late && online) return <Waiting nickname={me.nickname} hasCode={hasCode} late />;
  return (
    <Solo background="calm">
      <div className="bigicon">{online ? <Spinner /> : <Icon name="offline" />}</div>
      <h1 className="h1" aria-live="polite">Natija ochilmoqda</h1>
      <p className="lead">{online ? 'Bir necha soniya kuting.' : "Ballaringiz saqlangan. Internet qaytganda natija o'zi ochiladi."}</p>
    </Solo>
  );
}

export function Final({ me, podium, onHome }: { me: Me; podium: PodiumResult | null; onHome(): void }) {
  const online = useOnline();
  const home = <Button kind="primary" block onClick={onHome}>Bosh sahifa</Button>;
  if (!podium) {
    return (
      <Solo background="lime">
        <div className="bigicon"><Icon name={online ? 'trophy' : 'offline'} /></div>
        <h1 className="h1" aria-live="polite">O'yin tugadi</h1>
        <p className="lead row row--center">{online ? <><Spinner />O'rningiz hisoblanmoqda</> : "Ballaringiz saqlangan. Internet qaytganda o'rningiz chiqadi."}</p>
      </Solo>
    );
  }
  if (podium.score === 0) {
    return (
      <Solo background="lime">
        <div className="bigicon"><Icon name="trophy" /></div><h1 className="h1">O'yin tugadi</h1>
        <div className="card solo__card myrank"><p className="myrank__top"><b className="display">0 ball</b></p>
          <p>Bu safar ball to'planmadi. Yechimlarni o'qituvchi bilan ko'rib chiqing va yana urinib ko'ring.</p></div>
        {home}
      </Solo>
    );
  }
  const top = podium.rank <= 3;
  return (
    <Solo background="lime" className={top ? 'yakun' : ''}>
      {top && <Confetti count={26} />}
      <h1 className="h2 onpaper">{top ? 'Shohsupaga chiqdingiz!' : "O'yin tugadi"}</h1>
      <p className={`place display ${top ? 'place--top' : ''}`}>{podium.rank}<small>o'rin</small></p>
      <div className="card solo__card myrank">
        <p className="myrank__top"><b className="display">{points(podium.score)}</b></p>
        <p>{me.nickname}, {podium.players} o'quvchi ichida</p>
        <p className="strong">{distance(podium, 'ball yetmadi')}</p>
      </div>
      {home}
    </Solo>
  );
}

export function Kicked({ onHome }: { onHome(): void }) {
  return (
    <Solo background="lime"><div className="card solo__card">
      <EmptyState icon="exit" title="Siz o'yindan chiqarildingiz" text="O'qituvchidan so'rang yoki boshqa taxallus bilan kiring.">
        <Button kind="primary" block onClick={onHome}>Qayta kirish</Button>
      </EmptyState>
    </div></Solo>
  );
}

export function Closed({ onHome }: { onHome(): void }) {
  return (
    <Solo background="lime"><div className="card solo__card">
      <EmptyState icon="lock" title="O'yin yopildi" text="O'qituvchi bu xonani yopdi. Yangi PIN so'rang.">
        <Button kind="primary" block onClick={onHome}>Yangi PIN yozish</Button>
      </EmptyState>
    </div></Solo>
  );
}

export function Opening({ failed, onRetry }: { failed: boolean; onRetry(): void }) {
  return (
    <Solo background="lime"><div className="card solo__card">
      {failed ? (
        <EmptyState icon="warn" error title="O'yin ochilmadi" text="Server javob bermadi. O'zi qayta urinmoqda.">
          <Button kind="primary" icon="refresh" block onClick={onRetry}>Qayta urinish</Button>
        </EmptyState>
      ) : <EmptyState busy title="O'yin ochilmoqda" />}
    </div></Solo>
  );
}
