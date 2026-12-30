import { create as createQr } from 'qrcode';
import { useMemo, useState } from 'react';
import type { HostPlayer } from '../api/types';
import { Button } from '../ui/controls';
import { PinDisplay, Sticker } from '../ui/display';
import { Icon, Spinner } from '../ui/Icon';
import { Modal } from '../ui/Modal';
import { useOnline } from '../ui/surface';
import { teacherApi } from './api';
import type { StageProps } from './GamePage';
import { SoundButton, Stage } from './Stage';

const MANY = 30;

export function Lobby({ state, controls, onLeave }: StageProps) {
  const [kicking, setKicking] = useState<HostPlayer | null>(null);
  const [cancelling, setCancelling] = useState(false);
  const players = state.host?.players ?? [];
  const { locked, gameId, pin } = state;
  const { busy, failure, run, send } = controls;
  const many = players.length > MANY;

  const kick = async (player: HostPlayer) => {
    setKicking(null);
    await run('kick', () => teacherApi.kick(gameId, player.id));
  };
  const cancel = async () => {
    setCancelling(false);
    if (await send('end')) onLeave();
  };

  return (
    <>
      <Stage background="lime" className={`lobby ${many ? 'lobby--kop' : ''}`} failure={failure}
        head={<>
          <div className="lobby__pin">
            <p className="h2">Telefonda oching: <span className="lobby__url">{location.host}</span></p><PinDisplay pin={pin} />
          </div>
          <QrCard text={`${location.origin}/?pin=${pin}`} />
        </>}
        foot={<>
          <Button icon={locked ? 'unlock' : 'lock'} network busy={busy === 'lock'} aria-pressed={locked}
            onClick={() => void run('lock', () => teacherApi.lock(gameId, !locked))}>
            {locked ? 'Qulfni ochish' : 'Xonani qulflash'}
          </Button>
          <SoundButton />
          <Button kind="link" onClick={() => setCancelling(true)}>Bekor qilish</Button>
          <div className="stage__cta">
            <Button kind="primary" big icon="play" network busy={busy === 'start'} disabled={!players.length} onClick={() => void send('start')}>O'yinni boshlash</Button>
          </div>
        </>}>
        <div className="row row--between lobby__info">
          <h1 className="h2" aria-live="polite">{players.length ? `${players.length} o'quvchi kirdi` : 'Hali hech kim kirmadi'}</h1>
          {locked ? <Sticker color="coral" icon="lock">Xona qulflangan, yangi o'quvchi kira olmaydi</Sticker>
            : players.some(player => !player.ready) && <p className="row small strong"><Spinner />Shu belgi bor o'quvchida Python hali yuklanmoqda</p>}
        </div>
        {players.length ? (
          <div className={`chips ${many ? 'chips--many' : ''}`}>
            {players.map(player => <PlayerChip key={player.id} player={player} onKick={() => setKicking(player)} />)}
          </div>
        ) : <p className="lead">PIN kodni kiriting yoki QR kodni skaner qiling. Ismlar shu yerda chiqadi.</p>}
      </Stage>
      {kicking && (
        <Modal title={`${kicking.nickname} chiqarilsinmi?`} text="U o'yindan chiqadi. PIN bilan yana kirishi mumkin." onClose={() => setKicking(null)}>
          <div className="modal__acts">
            <Button kind="danger" network onClick={() => void kick(kicking)}>Chiqarish</Button><Button onClick={() => setKicking(null)}>Qoldirish</Button>
          </div>
        </Modal>
      )}
      {cancelling && (
        <Modal title="O'yin bekor qilinsinmi?" text="Xona yopiladi va hamma o'quvchi chiqadi." onClose={() => setCancelling(false)}>
          <div className="modal__acts">
            <Button kind="danger" network onClick={() => void cancel()}>O'yinni bekor qilish</Button><Button onClick={() => setCancelling(false)}>Davom etish</Button>
          </div>
        </Modal>
      )}
    </>
  );
}

function PlayerChip({ player, onKick }: { player: HostPlayer; onKick(): void }) {
  const online = useOnline();
  return (
    <button type="button" className={`chip ${player.ready ? '' : 'chip--wait'}`} disabled={!online} onClick={onKick}
      aria-label={`${player.nickname}, ${player.ready ? 'tayyor' : 'Python yuklanmoqda'}. Chiqarish`}>
      {!player.ready && <span className="chip__state"><Spinner /></span>}<span>{player.nickname}</span><Icon name="x" className="icon--kick" />
    </button>
  );
}

function QrCard({ text }: { text: string }) {
  const { size, path } = useMemo(() => {
    const { modules } = createQr(text, { errorCorrectionLevel: 'M' });
    let path = '';
    modules.data.forEach((dark, i) => { if (dark) path += `M${i % modules.size} ${Math.floor(i / modules.size)}h1v1h-1z`; });
    return { size: modules.size, path };
  }, [text]);
  return (
    <figure className="card qr">
      {/* Atrofida oq hoshiya bo'lmasa ayrim telefonlar o'qiy olmaydi */}
      <svg viewBox={`-2 -2 ${size + 4} ${size + 4}`} shapeRendering="crispEdges" role="img" aria-label="O'yinga kirish uchun QR kod"><path d={path} /></svg>
      <figcaption>Skaner qiling</figcaption>
    </figure>
  );
}
