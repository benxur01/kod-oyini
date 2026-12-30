import { useLayoutEffect, useRef, useState } from 'react';
import type { Scoreboard } from '../api/types';
import { number } from '../lib/format';
import { Button } from '../ui/controls';
import { EmptyState, RankMove, Skeleton, Sticker } from '../ui/display';
import { Icon, Spinner } from '../ui/Icon';
import { Modal } from '../ui/Modal';
import type { StageProps } from './GamePage';
import { PlayersButton, Stage } from './Stage';

export function ScoreboardStage({ state, controls, onPlayers }: StageProps) {
  const [ending, setEnding] = useState(false);
  const scoreboard = state.host?.scoreboard ?? null;
  const last = state.index + 1 >= state.total;
  const { busy, failure, send } = controls;
  const streak = scoreboard?.streaks[0];

  return (
    <>
      <Stage background="lime" failure={failure}
        head={<><h1 className="h1">Reyting</h1><Sticker color="sky" className="tilt-r sticker--xl">{state.index + 1}-savoldan keyin</Sticker></>}
        foot={<>
          <PlayersButton onClick={onPlayers} />
          {!last && <Button network busy={busy === 'end'} onClick={() => setEnding(true)}>O'yinni yakunlash</Button>}
          <div className="stage__cta">
            <Button kind="primary" big iconEnd="right" network busy={busy === 'next'} onClick={() => void send('next')}>{last ? "G'oliblarni ko'rsatish" : 'Keyingi savol'}</Button>
          </div>
        </>}>
        {!scoreboard ? (
          <div className="stack" aria-busy="true"><p className="row strong" role="status"><Spinner />Ballar hisoblanmoqda</p>
            {[1, 2, 3, 4, 5].map(i => <div key={i} className="board__row"><Skeleton width="4rem" height="4rem" /><Skeleton width="45%" height="2.5rem" /><Skeleton width="10rem" height="2.5rem" /><Skeleton width="10rem" height="2.5rem" /></div>)}
          </div>
        ) : !scoreboard.top[0]?.score ? (
          <EmptyState icon="trophy" title="Hali hech kimda ball yo'q" text="Birinchi to'g'ri javobdan keyin reyting shu yerda chiqadi." />
        ) : (
          <div className={`rank ${streak ? '' : 'rank--solo'}`}>
            <section aria-label="Birinchi beshlik"><Leaderboard rows={scoreboard.top} /></section>
            {streak && (
              <aside className="rank__side"><div className="card card--yellow streak"><span className="streak__icon"><Icon name="flame" /></span>
                <p className="streak__num display">{streak.streak}</p>
                <p className="streak__text">{streak.nickname} ketma-ket {streak.streak} ta savolni to'g'ri yechdi</p></div></aside>
            )}
          </div>
        )}
      </Stage>
      {ending && (
        <Modal title="O'yin yakunlansinmi?" text="Qolgan savollar berilmaydi, g'oliblar ochiladi." onClose={() => setEnding(false)}>
          <div className="modal__acts">
            <Button kind="danger" network onClick={() => { setEnding(false); void send('end'); }}>O'yinni yakunlash</Button><Button onClick={() => setEnding(false)}>Davom etish</Button>
          </div>
        </Modal>
      )}
    </>
  );
}

const SLIDE_AFTER = 700;

/** Qatorlar oldingi o'rnidan yangisiga suriladi. Beshlikka endi kirganlar pastdan chiqadi. */
function Leaderboard({ rows }: { rows: Scoreboard['top'] }) {
  const list = useRef<HTMLOListElement>(null);
  useLayoutEffect(() => {
    if (!list.current || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const items = [...list.current.children] as HTMLElement[];
    const tops = items.map(item => item.offsetTop);
    items.forEach((item, i) => {
      const before = Math.min(items.length - 1, Math.max(0, i + Number(item.dataset.moved)));
      item.style.transform = `translateY(${tops[before]! - tops[i]!}px)`;
    });
    const settle = () => items.forEach(item => {
      item.classList.add('is-moving');
      item.style.transform = '';
    });
    const timer = setTimeout(settle, SLIDE_AFTER);
    return () => {
      clearTimeout(timer);
      settle();
    };
  }, []);
  return (
    <ol className="board" ref={list}>
      {rows.map((row, i) => (
        <li key={row.nickname} className={`board__row ${i ? '' : 'board__row--first'}`} data-moved={row.rankChange}>
          <span className="board__rank">{row.rank}</span><span className="board__name">{row.nickname}</span><RankMove by={row.rankChange} /><span className="board__score">{number(row.score)}</span>
        </li>
      ))}
    </ol>
  );
}
