import { useEffect, useRef, useState } from 'react';
import { messageOf } from '../api/http';
import type { HostPlayer, Podium as PodiumData } from '../api/types';
import { number } from '../lib/format';
import { safeStorage } from '../lib/storage';
import { Button } from '../ui/controls';
import { Confetti, EmptyState, points, Sticker } from '../ui/display';
import { useDoubleClickGuard } from '../ui/useDoubleClickGuard';
import { AfterGame, type Next } from './AfterGame';
import type { StageProps } from './GamePage';
import { useOpenRoom } from './rooms';
import { Stage } from './Stage';

const PLACES = 3;
/** Avtomatik davom etishda har o'rin shuncha kutib ochiladi */
const UNFOLD = 4_000;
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
  // O'rinlar bitta bosqichda ochiladi, oxirgisidan keyin shu joyga "O'yinni yakunlash" chiqadi
  useDoubleClickGuard(step);
  const open = () => {
    steps.setItem(key, String(step + 1));
    setOpened(step + 1);
  };

  // Hodisalarda hammaning yakuniy bali yo'q, 4-o'rindan pastdagilar uchun kerak.
  useEffect(() => void client.refresh(), [client]);

  // Avtomatik davom etishda o'rinlar ham o'zi ochiladi. O'yinni yakunlash esa doim o'qituvchidan.
  const { quizId = null, settings } = state.host ?? {};
  const unfolding = podium !== null && step < PLACES && settings?.autoplay === true;
  const latest = useRef(open);
  useEffect(() => { latest.current = open; });
  useEffect(() => {
    if (!unfolding) return;
    const timer = setTimeout(() => latest.current(), UNFOLD);
    return () => clearTimeout(timer);
  }, [unfolding, step]);

  // Har qaysi yo'l bilan ketilsa ham o'yin yakunlanadi: aks holda u "davom etayotgan" bo'lib osilib qolardi.
  const room = useOpenRoom();
  /** Tanlangan yo'l: ketguncha tugmasi kutib turadi, o'tmasa qayta bosiladi */
  const [next, setNext] = useState<Next | null>(null);
  const go = async (then: Next) => {
    setNext(then);
    if (!finished && !await controls.send('end')) setNext(null);
    else if (then === 'report') onReport();
    else if (then !== 'again') onLeave();
    else if (quizId !== null) room.mutate({ quizId, ...(settings && { settings }) }, { onError: () => setNext(null) });
  };
  const played = state.status === 'PODIUM' || podium !== null;
  const failure = controls.failure || (room.isError ? messageOf(room.error) : '');
  const close = (
    <Button kind={played ? 'secondary' : 'primary'} network={!finished} busy={next === 'leave'} disabled={next !== null && next !== 'leave'}
      onClick={() => void go('leave')}>{finished ? "O'yinlarim" : "O'yinni yakunlash"}</Button>
  );
  const after = <AfterGame gameId={state.gameId} busy={next} again={quizId !== null} onNext={then => void go(then)} />;
  const title = (text: string) => <><h1 className="h1 podium-title" aria-live="polite">{text}</h1><Sticker className="tilt-r sticker--xl">{state.quizTitle}</Sticker></>;

  if (!podium) {
    return finished
      ? <Stage background="lime" head={title("O'yin yopildi")} actions={close}><EmptyState icon="lock" title="O'yin boshlanmasdan yopilgan" text="O'yinlarim sahifasidan yangisini boshlang." /></Stage>
      : <Stage background="lime" head={title("G'oliblar")} actions={close}><EmptyState busy title="Yakuniy ballar hisoblanmoqda" text="Bir necha soniya kuting." /></Stage>;
  }
  if (!top[0]?.score) {
    return (
      <Stage background="lime" className="winners winners--tugadi" head={title("O'yin tugadi")} actions={close} failure={failure}>
        <EmptyState icon="trophy" title="Hech kim ball to'plamadi" text="Hisobotda qaysi savol qiyin bo'lganini ko'rasiz." />
        {after}
      </Stage>
    );
  }

  const done = step === PLACES;
  return (
    <Stage background="lime" className={`winners ${done ? 'winners--tugadi' : ''}`} failure={failure} behind={done && <Confetti />}
      head={title(step === 1 ? "3-o'rin" : step === 2 ? "2-o'rin" : `G'olib: ${top[0].nickname}`)}
      actions={done ? close : <Button kind="primary" iconEnd="right" onClick={open}>{step === 1 ? "2-o'rinni ochish" : "G'olibni ochish"}</Button>}
      foot={done && (state.host?.players.length ?? 0) > PLACES && <Rest players={state.host?.players ?? []} />}>
      <Places top={top} step={step} />
      {done && after}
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
