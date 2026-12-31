import { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import type { CodeTask } from '../api/types';
import { KeyRow } from '../editor/KeyRow';
import type { EditorHandle } from '../editor/CodeEditor';
import { CodeEditor } from '../editor/load';
import { useKeyboard } from '../editor/useKeyboard';
import type { GameClient } from '../game/client';
import type { GameState, Me } from '../game/model';
import { useServerNow } from '../game/useGame';
import { number } from '../lib/format';
import { storage } from '../lib/storage';
import { difference, judge, type Lint } from '../python/explain';
import { python, usePythonStatus, type PythonStatus } from '../python/python';
import { PointsSticker } from '../ui/Choice';
import { CodeBlock, Output } from '../ui/Code';
import { Button } from '../ui/controls';
import { Notice, Page } from '../ui/display';
import { Icon, Spinner } from '../ui/Icon';
import { Modal } from '../ui/Modal';
import { LAST_SECONDS, TimerRing } from '../ui/Timer';
import { useOnline, useSurface } from '../ui/surface';
import { loadCode, saveCode, type Answer } from './storage';

const LINT_DELAY = 700;
const MAX_CODE = 10_000;
const KEY_ROW = 64;

const IDLE: Lint = { tone: 'idle', text: "Kod yozing. Xato bo'lsa, shu yerda ko'rinadi" };
const LOADING: Lint = { tone: 'busy', text: 'Python yuklanmoqda. Kod yozing, javobni yuborish ham mumkin' };
const FAILED: Lint = { tone: 'warn', text: 'Python yuklanmadi. Kod yozib, javobni yuboring, uni server tekshiradi' };

interface CodeScreenProps {
  client: GameClient;
  state: GameState;
  me: Me;
  task: CodeTask;
  /** Yuborilmoqda yoki internet kutmoqda */
  pending: Answer | null;
  onAnswer(code: string | null): void;
}

export function CodeScreen({ client, state, me, task, pending, onAnswer }: CodeScreenProps) {
  useSurface('telefon', 'calm');
  const online = useOnline();
  const status = usePythonStatus();
  const editor = useRef<EditorHandle>(null);
  const [initialCode] = useState(() => pending?.code ?? loadCode(storage, state.gameId, task.id) ?? `${task.starterCode}\n`);
  const [code, setCode] = useState(initialCode);
  const [focused, setFocused] = useState(false);
  const [skipping, setSkipping] = useState(false);
  const keyboard = useKeyboard(focused);
  const typing = keyboard !== null;
  const { lint, trial, running, tryOut } = useSample(code, task, status, pending !== null);

  const now = useServerNow(client, true);
  const left = Math.max(0, (state.endsAt ?? now) - now);

  const change = useCallback((next: string) => {
    setCode(next);
    saveCode(storage, state.gameId, task.id, next);
  }, [state.gameId, task.id]);

  // Klaviatura ochilganda yozilayotgan qator uning ustida qolsin.
  useEffect(() => {
    if (typing) editor.current?.reveal();
  }, [typing, keyboard]);

  const covered = () => typing ? { top: 76, bottom: keyboard + KEY_ROW }
    : { top: 76, bottom: matchMedia('(min-width: 768px)').matches ? 24 : 170 };

  const tooLong = code.length > MAX_CODE;
  const locked = pending !== null;
  return (
    <Page className="student code" banner="Internet uzildi. Kodingiz saqlangan"
      style={typing ? { paddingBottom: keyboard + KEY_ROW } : undefined}>
      <header className="codehead"><div className="codehead__in">
        <p className="codehead__n"><b>{state.index + 1} / {state.total}</b><span className="sr"> savol</span></p>
        <p className="codehead__score"><b>{number(me.score)}</b> ball</p>
        <TimerRing left={left} total={task.timeLimitSeconds * 1000} />
      </div></header>
      <p className="sr" role="status">{left > 0 && left <= LAST_SECONDS ? '10 soniya qoldi' : ''}</p>
      <main className="codewrap">
        <PointsSticker mode={task.points} />
        <h1 className="h1">{task.title}</h1><p className="codewrap__text">{task.statement}</p>
        <div id="muharrir">
          <Suspense fallback={<CodeBlock code={initialCode} label="Python kodi" />}>
            <CodeEditor ref={editor} initialCode={initialCode} label="Python kodi" readOnly={locked} mark={lint}
              onChange={change} onFocusChange={setFocused} covered={covered} />
          </Suspense>
        </div>
        <LintBar lint={lint} />
        {tooLong && <Notice tone="bad">Kod 10 000 belgidan oshmasin. Ortiqcha qatorlarni o'chiring.</Notice>}
        {locked && !online && <Notice tone="warn">Javobingiz saqlandi. Internet qaytganda o'zi yuboriladi.</Notice>}
        <section className="stack-s"><h2 className="strong">Tekshiruv kodi</h2><CodeBlock code={task.sampleCheck} label="Tekshiruv kodi" /></section>
        <section className="stack-s"><h2 className="strong">Kutilgan natija</h2><Output label="Kutilgan natija">{task.sampleOutput}</Output></section>
        {trial && (
          <section className="stack-s" id="sinov" ref={intoView}>
            <h2 className="strong">Sizning natijangiz</h2>
            <Output label="Sizning natijangiz">{trial.output}</Output>
            <Notice tone={trial.ok ? 'ok' : 'bad'}>{trial.text}</Notice>
          </section>
        )}
      </main>
      <footer className={`actions ${typing ? 'actions--klav' : ''}`}><div className="actions__in">
        <Button className="a-try" icon="play" busy={running} disabled={locked || status !== 'ready'} onClick={() => void tryOut()}>Sinab ko'rish</Button>
        <Button className="a-send" kind="primary" icon="send" busy={locked} disabled={tooLong} onClick={() => onAnswer(code)}>
          {locked ? 'Yuborilmoqda' : 'Javobni yuborish'}
        </Button>
        <Button className="a-skip" network disabled={locked} onClick={() => setSkipping(true)}>O'tkazib yuborish</Button>
      </div></footer>
      {typing && <div className="kbd" style={{ bottom: keyboard }}><div className="kbd__row"><KeyRow onKey={text => editor.current?.insert(text)} /></div></div>}
      {skipping && !locked && (
        <Modal title="O'tkazib yuborasizmi?" text="Bu savolga 0 ball beriladi. Keyin qaytib bo'lmaydi." onClose={() => setSkipping(false)}>
          <div className="modal__acts">
            <Button kind="danger" network onClick={() => { setSkipping(false); onAnswer(null); }}>O'tkazib yuborish</Button>
            <Button onClick={() => setSkipping(false)}>Yozishda davom etish</Button>
          </div>
        </Modal>
      )}
    </Page>
  );
}

function LintBar({ lint }: { lint: Lint }) {
  const { tone, text, detail } = lint;
  return (
    <div className={`lint ${tone === 'idle' || tone === 'busy' ? '' : `lint--${tone}`}`} role="status" aria-live="polite">
      {tone === 'busy' ? <Spinner /> : <Icon name={{ idle: 'pencil', bad: 'x', warn: 'warn', ok: 'check' }[tone] as 'x'} />}
      <div>{text}{detail && <small className={detail.includes('Error') ? 'mono' : ''}>{detail}</small>}</div>
    </div>
  );
}

interface Trial {
  code: string;
  output: string;
  ok: boolean;
  text: string;
}

const intoView = (element: HTMLElement | null) => element?.scrollIntoView({ block: 'nearest' });

/**
 * Kodni namuna test bilan ishga tushiradi: yozish to'xtagach o'zi (lint), "Sinab ko'rish" bosilganda esa natijasi
 * bilan (trial). Ikkalasi ham faqat aynan tekshirilgan kodga tegishli.
 */
function useSample(code: string, task: CodeTask, status: PythonStatus, locked: boolean) {
  const [last, setLast] = useState<{ code: string; lint: Lint } | null>(null);
  const [trial, setTrial] = useState<Trial | null>(null);
  const [running, setRunning] = useState(false);
  const untouched = code.trim() === task.starterCode.trim();
  const checked = last?.code === code;

  const run = useCallback(async () => {
    const result = await python.run(code, task.sampleCheck);
    if (!result) return null;
    const lint = judge(result, code, task.sampleOutput);
    setLast({ code, lint });
    return { result, lint };
  }, [code, task]);

  useEffect(() => {
    if (locked || untouched || checked || status !== 'ready') return;
    const timer = setTimeout(() => void run(), LINT_DELAY);
    return () => clearTimeout(timer);
  }, [run, status, locked, untouched, checked]);

  const tryOut = async () => {
    setRunning(true);
    const outcome = await run();
    setRunning(false);
    if (!outcome) return;
    const { result, lint } = outcome;
    const ok = lint.tone === 'ok';
    setTrial({
      code, ok,
      output: [result.output.trimEnd(), result.error].filter(Boolean).join('\n'),
      text: ok ? "Natija to'g'ri. Endi javobni yuboring." : result.error ? lint.text : difference(result.output, task.sampleOutput),
    });
  };

  const lint = last && checked ? last.lint : status === 'failed' ? FAILED : status !== 'ready' ? LOADING
    // Yashil belgi o'zgargan kodda qolmaydi, xato esa yangi natija chiqquncha turadi.
    : untouched || !last || last.lint.tone === 'ok' ? IDLE : last.lint;
  return { lint, tryOut, running, trial: trial?.code === code ? trial : null };
}
