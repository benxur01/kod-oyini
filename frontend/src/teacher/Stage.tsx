import type { ReactNode } from 'react';
import type { GameState } from '../game/model';
import { play, useMuted } from '../lib/sound';
import { Button } from '../ui/controls';
import { Page, PinDisplay, Sticker, Toast } from '../ui/display';
import { useSurface } from '../ui/surface';

/** Proyektor ekrani: tepa, o'rta va tugmalar qatori. */
export function Stage({ background, className = '', head, foot, failure, behind, children }: {
  background: 'lime' | 'sky'; className?: string; head: ReactNode; foot?: ReactNode; failure?: string;
  /** Sahna orqasidagi bezak */
  behind?: ReactNode; children: ReactNode;
}) {
  useSurface('proyektor', background);
  return (
    <Page className={`stage ${className}`}>
      {behind}
      <header className="stage__head">{head}</header>
      <main className="stage__main">{children}</main>
      {(foot || failure) && (
        <footer className="stage__foot">{failure && <div className="stage__failure"><Toast tone="bad">{failure}</Toast></div>}{foot}</footer>
      )}
    </Page>
  );
}

export function QuestionHead({ state, children }: { state: GameState; children?: ReactNode }) {
  return (
    <>
      <Sticker color="yellow" className="tilt-l sticker--xl">{state.index + 1}-savol / {state.total}</Sticker>
      {children ?? <PinDisplay pin={state.pin} small />}
    </>
  );
}

export const PlayersButton = ({ onClick }: { onClick(): void }) => <Button icon="users" onClick={onClick}>Ro'yxat</Button>;

export function SoundButton() {
  const [muted, toggle] = useMuted();
  return (
    <Button icon={muted ? 'mute' : 'sound'} aria-pressed={muted} onClick={() => { toggle(); play('join'); }}>
      {muted ? 'Ovozni yoqish' : "Ovozni o'chirish"}
    </Button>
  );
}
