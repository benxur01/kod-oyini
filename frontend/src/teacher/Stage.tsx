import type { ReactNode } from 'react';
import type { GameClient } from '../game/client';
import type { GameState } from '../game/model';
import { useServerNow } from '../game/useGame';
import { play, useMuted } from '../lib/sound';
import { PointsSticker } from '../ui/Choice';
import { Button } from '../ui/controls';
import { Page, PinDisplay, Sticker, Toast } from '../ui/display';
import { useSurface } from '../ui/surface';
import type { Controls } from './GamePage';
import { changeSettings } from './rooms';

/** Proyektor ekrani: tepa, o'rta va kerak bo'lsa pastki qator. Asosiy tugma hamma bosqichda tepada, o'ngda (`actions` oxirida). */
export function Stage({ background, className = '', head, actions, foot, failure, behind, children }: {
  background: 'lime' | 'sky' | 'calm'; className?: string; head: ReactNode; actions?: ReactNode; foot?: ReactNode; failure?: string;
  /** Sahna orqasidagi bezak */
  behind?: ReactNode; children: ReactNode;
}) {
  useSurface('proyektor', background);
  return (
    <Page className={`stage ${className}`}>
      {behind}
      <header className="stage__head">
        <div className="stage__title">{head}</div>
        {actions && <div className="stage__acts">{actions}</div>}
        {failure && <div className="stage__failure"><Toast tone="bad">{failure}</Toast></div>}
      </header>
      <main className="stage__main">{children}</main>
      {foot && <footer className="stage__foot">{foot}</footer>}
    </Page>
  );
}

/** "2-savol / 5" va ball turi. `children`: shu bosqich sarlavhasi. */
export function QuestionHead({ state, children }: { state: GameState; children?: ReactNode }) {
  const mode = state.task?.points ?? state.intro?.points ?? 'STANDARD';
  return (
    <>
      <Sticker color="yellow" className="tilt-l sticker--xl">{state.index + 1}-savol / {state.total}</Sticker>
      <PointsSticker mode={mode} className="tilt-r sticker--xl" />
      {children}
    </>
  );
}

/** O'yin paytida kechikkan o'quvchi ham kira olishi uchun PIN, keyin yordamchi tugmalar, oxirida asosiysi. */
export function StageActions({ state, controls, onPlayers, children }: { state: GameState; controls: Controls; onPlayers(): void; children?: ReactNode }) {
  return <><PinDisplay pin={state.pin} small /><SoundButton /><AutoplayButton state={state} controls={controls} /><PlayersButton onClick={onPlayers} />{children}</>;
}

/** Avtomatik davom etish o'yin paytida ham yoqiladi va o'chiriladi. */
function AutoplayButton({ state: { gameId, host }, controls: { busy, run } }: { state: GameState; controls: Controls }) {
  if (!host) return null;
  const { settings } = host;
  return (
    <Button icon="forward" compact network busy={busy.includes('autoplay')} aria-pressed={settings.autoplay}
      onClick={() => void run('autoplay', () => changeSettings(gameId, { ...settings, autoplay: !settings.autoplay }))}>
      {settings.autoplay ? "Avtomatik davom etishni o'chirish" : 'Avtomatik davom etishni yoqish'}
    </Button>
  );
}

/** Keyingi bosqich. Avtomatik davom etishda tugmada qolgan soniya ham turadi, kutmasdan bossa ham bo'ladi. */
export function NextButton({ client, state, controls, children }: { client: GameClient; state: GameState; controls: Controls; children: string }) {
  const nextAt = state.host?.nextAt ?? null;
  const now = useServerNow(client, nextAt !== null);
  return (
    <Button kind="primary" iconEnd="right" network busy={controls.moving === 'next'} waiting={controls.moving !== null} onClick={() => void controls.send('next')}>
      {children}{nextAt !== null && <span className="ozi" aria-hidden="true">{Math.max(0, Math.ceil((nextAt - now) / 1000))}</span>}
    </Button>
  );
}

export const PlayersButton = ({ onClick }: { onClick(): void }) => <Button icon="users" compact onClick={onClick}>Ro'yxat</Button>;

export function SoundButton() {
  const [muted, toggle] = useMuted();
  return (
    <Button icon={muted ? 'mute' : 'sound'} compact aria-pressed={muted} onClick={() => { toggle(); play('join'); }}>
      {muted ? 'Ovozni yoqish' : "Ovozni o'chirish"}
    </Button>
  );
}
