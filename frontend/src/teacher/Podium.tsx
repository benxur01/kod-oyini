import { useEffect, useState } from 'react';
import type { HostPlayer, Podium as PodiumData } from '../api/types';
import { number } from '../lib/format';
import { safeStorage } from '../lib/storage';
import { Button } from '../ui/controls';
import { Confetti, EmptyState, points, Sticker } from '../ui/display';
import type { StageProps } from './GamePage';
import { Stage } from './Stage';

const PLACES = 3;
/** Qaysi o'ringacha ochilgani: sahifa yangilansa sahna boshidan boshlanmasin. */
const steps = safeStorage(() => sessionStorage);

export function Podium({ client, state, controls, onLeave, onReport }: StageProps) {
  const key = `kod-oyini:shohsupa:${state.gameId}`;
  const podium = state.host?.podium ?? null;
  const top = podium?.top ?? [];
  const finished = state.status === 'FINISHED';
  const first = PLACES + 1 - top.length;
  const [opened, setOpened] = useState(() => Number(steps.getItem(key)));
  const step = finished ? PLACES : Math.max(first, opened);

  // Hodisalarda hammaning yakuniy bali yo'q, 4-o'rindan pastdagilar uchun kerak.
  useEffect(() => void client.refresh(), [client]);

  // Hisobot ochilganda ham o'yin yakunlanadi: aks holda u "davom etayotgan" bo'lib osilib qolardi.
  const [next, setNext] = useState<'leave' | 'report' | null>(null);
  const finish = async (then: 'leave' | 'report') => {
    setNext(then);
    if (finished || await controls.send('end')) (then === 'report' ? onReport : onLeave)();
  };
  const ending = controls.busy === 'end';
  const played = state.status === 'PODIUM' || podium !== null;
  const close = (
    <>
      <Button big={!played} kind={played ? 'secondary' : 'primary'} network={!finished} busy={ending && next === 'leave'} disabled={ending && next !== 'leave'}
        onClick={() => void finish('leave')}>{finished ? "O'yinlarim" : "O'yinni yakunlash"}</Button>
      {played && <Button kind="primary" big icon="chart" network busy={ending && next === 'report'} disabled={ending && next !== 'report'}
        onClick={() => void finish('report')}>Hisobotni ochish</Button>}
    </>
  );
  const title = (text: string) => <><h1 className="h1 podium-title" aria-live="polite">{text}</h1><Sticker className="tilt-r sticker--xl">{state.quizTitle}</Sticker></>;
  const foot = <div className="stage__cta">{close}</div>;

  if (!podium) {
    return finished
      ? <Stage background="lime" head={title("O'yin yopildi")} foot={foot}><EmptyState icon="lock" title="O'yin boshlanmasdan yopilgan" text="O'yinlarim sahifasidan yangisini boshlang." /></Stage>
      : <Stage background="lime" head={title("G'oliblar")} foot={foot}><EmptyState busy title="Yakuniy ballar hisoblanmoqda" text="Bir necha soniya kuting." /></Stage>;
  }
  if (!top[0]?.score) {
    return (
      <Stage background="lime" head={title("O'yin tugadi")} foot={foot} failure={controls.failure}>
        <EmptyState icon="trophy" title="Hech kim ball to'plamadi" text="Hisobotda qaysi savol qiyin bo'lganini ko'rasiz." />
      </Stage>
    );
  }

  const open = () => {
    steps.setItem(key, String(step + 1));
    setOpened(step + 1);
  };
  const done = step === PLACES;
  return (
    <Stage background="lime" className="winners" failure={controls.failure} behind={done && <Confetti />}
      head={title(step === 1 ? "3-o'rin" : step === 2 ? "2-o'rin" : `G'olib: ${top[0].nickname}`)}
      foot={done ? <><Rest players={state.host?.players ?? []} />{foot}</>
        : <div className="stage__cta"><Button kind="primary" big iconEnd="right" onClick={open}>{step === 1 ? "2-o'rinni ochish" : "G'olibni ochish"}</Button></div>}>
      <Places top={top} step={step} />
    </Stage>
  );
}

/** step 1: faqat 3-o'rin ochiq, 2: 2- va 3-o'rin, 3: hammasi */
function Places({ top, step }: { top: PodiumData['top']; step: number }) {
  return (
    <ol className="podium">
      {[2, 1, 3].map(place => {
        const row = top[place - 1];
        if (!row) return <li key={place} aria-hidden="true" />;
        const newest = PLACES + 1 - step;
        const hidden = place < newest;
        return (
          <li key={place} className={`podium__place podium__place--${place} ${hidden ? 'is-hidden' : ''} ${place === newest ? 'is-new' : ''}`}>
            <div className="podium__name">{hidden ? <><b>?</b><span>ball</span></> : <><b>{row.nickname}</b><span>{points(row.score)}</span></>}</div>
            <div className="podium__block" role="img" aria-label={`${place}-o'rin`}>{place}</div>
          </li>
        );
      })}
    </ol>
  );
}

function Rest({ players }: { players: HostPlayer[] }) {
  const ordered = [...players].sort((a, b) => b.score - a.score || a.nickname.toLowerCase().localeCompare(b.nickname.toLowerCase()));
  return (
    <ol className="rest" start={PLACES + 1}>
      {ordered.slice(PLACES, PLACES + 4).map((player, i) => (
        <li key={player.id} className="rest__item"><b>{PLACES + 1 + i}</b><span>{player.nickname}</span><span className="rest__ball">{number(player.score)}</span></li>
      ))}
    </ol>
  );
}
