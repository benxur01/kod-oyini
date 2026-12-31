import { useEffect, useState, useSyncExternalStore } from 'react';
import { Navigate, useNavigate } from 'react-router';
import type { GameState, Me } from '../game/model';
import { useGame } from '../game/useGame';
import type { GameClient } from '../game/client';
import { storage } from '../lib/storage';
import { loadEditor } from '../editor/load';
import { python, usePythonStatus } from '../python/python';
import { OnlineContext } from '../ui/surface';
import { AnswerBox, shouldAutoSend } from './answers';
import { AnswerScreen } from './AnswerScreen';
import { playerHeaders, studentApi } from './api';
import { CodeScreen } from './CodeScreen';
import { Closed, Countdown, Final, Kicked, Opening, Result, ResultPending, Sent, Skipped, Waiting } from './screens';
import { clearGame, clearPlayer, isSkipped, loadCode, loadPlayer, type Player } from './storage';

export default function GamePage() {
  const [player] = useState(() => loadPlayer(storage));
  return player ? <StudentGame player={player} /> : <Navigate to="/" replace />;
}

const RECHECK = 20_000;

function StudentGame({ player }: { player: Player }) {
  const navigate = useNavigate();
  const { gameId, token } = player;
  const [api] = useState(() => studentApi(gameId, token));
  const { client, state, online, kicked, error } = useGame(() => ({
    gameId, channels: ['game', 'result'], headers: async () => playerHeaders(token), fetchState: api.state, recheckEvery: RECHECK,
  }));
  const [box] = useState(() => new AnswerBox({
    gameId, store: storage, post: api.submit,
    onSettled(answer) {
      if (answer.status === 'delivered') client.markSubmitted(answer.taskId);
      void client.refresh();
    },
  }));
  const out = kicked || error === 'gone';
  const over = state?.status === 'PODIUM' || state?.status === 'FINISHED';

  // Kod savoli bo'lmagan o'yinda Python (13 MB) ham, muharrir ham yuklanmaydi.
  usePython(api.ready, online, out || over || !state?.hasCode);
  useAnswerDelivery(box, client, state, online);

  useEffect(() => {
    if (out) clearPlayer(storage);
    else if (over) clearGame(storage);
  }, [out, over]);

  const home = () => {
    clearPlayer(storage);
    void navigate('/');
  };
  return (
    <OnlineContext value={online}>
      {out ? <Kicked onHome={home} />
        : !state?.me ? <Opening failed={error === 'failed'} onRetry={() => void client.refresh()} />
          : <Screen client={client} state={state} me={state.me} box={box} onHome={home} />}
    </OnlineContext>
  );
}

function Screen({ client, state, me, box, onHome }: { client: GameClient; state: GameState; me: Me; box: AnswerBox; onHome(): void }) {
  const latest = useSyncExternalStore(box.subscribe, box.getAnswer);
  const { task } = state;
  const answer = latest?.index === state.index ? latest : null;
  switch (state.status) {
    case 'LOBBY':
      return <Waiting nickname={me.nickname} hasCode={state.hasCode} />;
    case 'COUNTDOWN':
      return <Countdown client={client} state={state} />;
    case 'QUESTION':
      if (isSkipped(answer) && answer?.status !== 'rejected') return <Skipped />;
      if (!task || me.submitted || (answer && answer.status !== 'pending')) return <Sent state={state} me={me} answer={answer} />;
      if (task.type !== 'CODE') {
        // Bosilgan zahoti kutish ekrani: internet yo'q bo'lsa ham javob saqlangan, tugmalar qayta chiqmaydi.
        return answer ? <Sent state={state} me={me} answer={answer} /> : (
          <AnswerScreen key={task.id} client={client} state={state} me={me} task={task}
            onAnswer={choice => box.choose({ taskId: task.id, index: state.index }, choice)} />
        );
      }
      return <CodeScreen key={task.id} client={client} state={state} me={me} task={task} pending={answer}
        onAnswer={code => box.submit({ taskId: task.id, index: state.index }, code, false)} />;
    case 'GRADING':
      return isSkipped(answer) ? <Skipped /> : <Sent state={state} me={me} answer={answer} />;
    case 'REVEAL':
    case 'SCOREBOARD':
      return me.round ? <Result round={me.round} me={me} answer={answer} /> : <ResultPending client={client} me={me} hasCode={state.hasCode} />;
    case 'PODIUM':
      return <Final me={me} podium={me.podium} onHome={onHome} />;
    case 'FINISHED':
      return me.podium ? <Final me={me} podium={me.podium} onHome={onHome} /> : <Closed onHome={onHome} />;
  }
}

/** Python va muharrir kutish paytida yuklanadi. Tayyor bo'lgach proyektordagi ism yonidagi belgi o'chadi. */
function usePython(sendReady: () => Promise<void>, online: boolean, stopped: boolean): void {
  const status = usePythonStatus();
  const [told, setTold] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (stopped) return;
    void loadEditor();
    python.start();
  }, [stopped]);

  useEffect(() => {
    if (online && !stopped && python.getStatus() === 'failed') python.start();
  }, [online, stopped]);

  useEffect(() => {
    if (told || stopped || !online || status !== 'ready') return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    sendReady().then(() => setTold(true), () => { timer = setTimeout(() => setAttempt(n => n + 1), 3_000); });
    return () => clearTimeout(timer);
  }, [told, stopped, online, status, attempt, sendReady]);
}

/** Vaqt tugaganda o'zi yuboradi va ulanish qaytganda kutib turgan javobni jo'natadi. */
function useAnswerDelivery(box: AnswerBox, client: GameClient, state: GameState | null, online: boolean): void {
  useEffect(() => {
    void box.flush();
    return () => box.stop();
  }, [box, online]);

  const status = state?.status;
  const task = state?.task ?? null;
  const gameId = state?.gameId;
  const index = state?.index ?? -1;
  const submitted = state?.me?.submitted ?? false;
  const endsAt = state?.endsAt ?? null;
  useEffect(() => {
    if (task) box.forgetOthers(task.id);
    if (!task || task.type !== 'CODE' || !gameId || submitted || (status !== 'QUESTION' && status !== 'GRADING')) return;
    const check = () => {
      const code = loadCode(storage, gameId, task.id) ?? task.starterCode;
      const answered = box.getAnswer()?.taskId === task.id;
      if (shouldAutoSend({ status, endsAt, now: client.clock.now(), answered, code, starter: task.starterCode })) {
        box.submit({ taskId: task.id, index }, code, true);
      }
    };
    check();
    const timer = setInterval(check, 200);
    return () => clearInterval(timer);
  }, [box, client, status, task, index, gameId, submitted, endsAt]);
}
