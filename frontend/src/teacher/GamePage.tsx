import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { hasCode, messageOf } from '../api/http';
import { session } from '../api/session';
import type { GameStatus } from '../api/types';
import type { GameClient } from '../game/client';
import type { GameState } from '../game/model';
import { useGame } from '../game/useGame';
import { play } from '../lib/sound';
import { Button } from '../ui/controls';
import { EmptyState, Logo } from '../ui/display';
import { OnlineContext } from '../ui/surface';
import { useDoubleClickGuard } from '../ui/useDoubleClickGuard';
import { teacherApi, type HostAction } from './api';
import { Lobby } from './Lobby';
import { PlayersDialog } from './PlayersDialog';
import { Podium } from './Podium';
import { CountdownStage, QuestionStage } from './Question';
import { Reveal } from './Reveal';
import { ScoreboardStage } from './Scoreboard';
import { Stage } from './Stage';

/** WebSocket ulanishida token shundan eskirgan bo'lsa yangilanadi (u 15 daqiqa yashaydi). */
const TOKEN_AGE = 10 * 60_000;
const RECHECK = 10_000;

/**
 * Boshqaruv tugmalari. Bosish jim yo'qolmasin: kutayotgan amalning tugmasi buni ko'rsatib turadi, qolganlari esa ishlayveradi.
 * Xato shu bosqich ekranida ko'rinadi.
 */
export interface Controls {
  /** Shu bosqichda yuborilgan buyruq. Bosqich almashguncha boshqasi yuborilmaydi, yangi bosqich esa javobini kutmaydi. */
  moving: HostAction | null;
  /** Bajarilayotgan boshqa amallar: bir-birini ham, buyruqlarni ham to'xtatmaydi */
  busy: readonly string[];
  failure: string;
  /** O'tdimi, shuni qaytaradi */
  send(action: HostAction): Promise<boolean>;
  run(name: string, work: () => Promise<unknown>): Promise<boolean>;
}

export interface StageProps {
  client: GameClient;
  state: GameState;
  controls: Controls;
  onLeave(): void;
  onReport(): void;
  /** O'quvchilar ro'yxatini ochadi */
  onPlayers(): void;
}

/** Ro'yxat oynasi shu bosqichlarda ochiladi va bosqich almashsa ham ochiq qoladi. */
const PLAYING: readonly GameStatus[] = ['COUNTDOWN', 'QUESTION', 'GRADING', 'REVEAL', 'SCOREBOARD'];

export function GamePage({ gameId }: { gameId: string }) {
  const navigate = useNavigate();
  const { client, state, online, error } = useGame(() => ({
    gameId, channels: ['game', 'host'], recheckEvery: RECHECK, fetchState: () => teacherApi.state(gameId),
    headers: async () => ({ Authorization: `Bearer ${await session.freshToken(TOKEN_AGE)}` }),
  }));
  const controls = useControls(client, state);
  useDoubleClickGuard(`${state?.status}:${state?.index}`);
  useSounds(state);
  useHiddenText(client, state);
  const leave = () => void navigate('/oqituvchi');

  return (
    <OnlineContext value={online}>
      {error === 'gone' ? (
        <Stage background="lime" head={<Logo />}>
          <EmptyState icon="search" title="O'yin topilmadi" text="Bu o'yin yo'q yoki boshqa hisobga tegishli.">
            <Button kind="primary" onClick={leave}>O'yinlarim</Button>
          </EmptyState>
        </Stage>
      ) : !state?.host ? (
        <Stage background="lime" head={<Logo />}>
          {error === 'failed' ? (
            <EmptyState icon="warn" error title="O'yin ochilmadi" text="Server javob bermadi. O'zi qayta urinmoqda.">
              <Button kind="primary" icon="refresh" onClick={() => void client.refresh()}>Qayta urinish</Button>
            </EmptyState>
          ) : <EmptyState busy title="Xona ochilmoqda" text="PIN kod bir necha soniyada chiqadi." />}
        </Stage>
      ) : <Playing client={client} state={state} controls={controls} onLeave={leave}
        onReport={() => void navigate(`/oqituvchi/hisobot/${gameId}`)} />}
    </OnlineContext>
  );
}

function Playing(props: Omit<StageProps, 'onPlayers'>) {
  const [listing, setListing] = useState(false);
  return (
    <>
      <CurrentStage {...props} onPlayers={() => setListing(true)} />
      {listing && PLAYING.includes(props.state.status) && (
        <PlayersDialog state={props.state} controls={props.controls} onClose={() => setListing(false)} />
      )}
    </>
  );
}

function CurrentStage(props: StageProps) {
  const { state } = props;
  switch (state.status) {
    case 'LOBBY': return <Lobby {...props} />;
    case 'COUNTDOWN': return <CountdownStage {...props} />;
    case 'QUESTION':
    case 'GRADING': return <QuestionStage {...props} />;
    case 'REVEAL': return <Reveal key={state.index} {...props} />;
    case 'SCOREBOARD': return <ScoreboardStage key={state.index} {...props} />;
    case 'PODIUM':
    case 'FINISHED': return <Podium {...props} />;
  }
}

interface Pending {
  /** Bosqich buyrug'ida bosqichning o'zi, boshqa amalda nomi. Bitta kalitda bir vaqtda bitta ish. */
  key: string;
  action: HostAction | null;
}

function useControls(client: GameClient, state: GameState | null): Controls {
  const [pending, setPending] = useState<readonly Pending[]>([]);
  const [failure, setFailure] = useState({ at: '', text: '' });
  const latest = useRef(pending);
  const at = `${state?.status}:${state?.index}`;

  const start = async (item: Pending, work: () => Promise<unknown>) => {
    if (latest.current.some(({ key }) => key === item.key)) return false;
    const update = (list: readonly Pending[]) => {
      latest.current = list;
      setPending(list);
    };
    const finish = () => update(latest.current.filter(other => other !== item));
    update([...latest.current, item]);
    setFailure({ at, text: '' });
    try {
      await work();
    } catch (error) {
      const refreshed = client.refresh();
      // Holat boshqa oynada yoki soat bo'yicha almashib bo'lgan: yangisi kelguncha tugma kutadi, xato ko'rsatilmaydi.
      if (hasCode(error, 'WRONG_PHASE', 'GAME_OVER')) void refreshed.then(finish);
      else {
        setFailure({ at, text: messageOf(error) });
        finish();
      }
      return false;
    }
    // Natija ekranga hodisada chiqadi. U yo'qolgan bo'lsa shu so'rovda keladi, ungacha tugma eski holatdan qayta bosilmasin.
    void client.refresh().then(finish);
    return true;
  };

  return {
    moving: pending.find(({ key }) => key === at)?.action ?? null,
    busy: pending.filter(({ action }) => action === null).map(({ key }) => key),
    failure: failure.at === at ? failure.text : '',
    run: (name, work) => start({ key: name, action: null }, work),
    send: async action => state !== null && start({ key: at, action }, () =>
      teacherApi.command(state.gameId, action, { expectedStatus: state.status, expectedIndex: state.index })),
  };
}

/** Matni telefonlarga yuborilmaydigan xonada proyektor uni alohida hodisada oladi. U yo'qolsa, holat qayta so'raladi. */
function useHiddenText(client: GameClient, state: GameState | null): void {
  const waiting = state?.host != null && (state.intro?.textHidden === true || (state.task?.type !== 'CODE' && state.task?.textHidden === true));
  useEffect(() => {
    if (!waiting) return;
    const timer = setTimeout(() => void client.refresh(), 400);
    return () => clearTimeout(timer);
  }, [client, waiting, state?.phaseSeq]);
}

function useSounds(state: GameState | null): void {
  const status = state?.status;
  const count = state?.host?.players.length ?? 0;
  const before = useRef({ status, count });
  useEffect(() => {
    const { status: from, count: players } = before.current;
    before.current = { status, count };
    if (status === 'LOBBY' && from === 'LOBBY' && count > players) play('join');
    if (status === 'QUESTION' && from === 'COUNTDOWN') play('go');
    if (status === 'GRADING' && from === 'QUESTION') play('end');
  }, [status, count]);
}
