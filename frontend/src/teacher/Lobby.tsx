import { create as createQr } from 'qrcode';
import { useMemo, useState } from 'react';
import type { HostPlayer } from '../api/types';
import { pinText } from '../lib/format';
import { Button } from '../ui/controls';
import { Badge, PinDisplay, Sticker } from '../ui/display';
import { Icon, Spinner } from '../ui/Icon';
import { Modal } from '../ui/Modal';
import { useOnline } from '../ui/surface';
import { useFullscreen } from '../ui/useFullscreen';
import { teacherApi } from './api';
import type { StageProps } from './GamePage';
import { LockButton } from './PlayersDialog';
import { SettingsPanel } from './SettingsPanel';
import { SoundButton, Stage } from './Stage';

const MANY = 30;

export function Lobby({ state, controls, onLeave }: StageProps) {
  const [kicking, setKicking] = useState<HostPlayer | null>(null);
  const [cancelling, setCancelling] = useState(false);
  const [warning, setWarning] = useState(false);
  const [setting, setSetting] = useState(false);
  const [scanning, setScanning] = useState(false);
  const players = state.host?.players ?? [];
  const { locked, gameId, pin, hasCode } = state;
  const { moving, busy, failure, run, send } = controls;
  const many = players.length > MANY;
  const judgeWorking = state.host?.judgeWorking ?? true;
  // O'qituvchi saytni localhost dan ochgan bo'lishi mumkin: telefonlarga kerakli manzilni server biladi.
  const address = state.host?.joinAddress ?? location.origin;
  const site = address.replace(/^https?:\/\//, '');
  // Taxallusni sayt bersa, telefon uni so'ramasin: buni havolaning o'zi aytadi, qoidani esa baribir server qo'llaydi.
  const link = `${address}/?${new URLSearchParams({ pin, kod: state.host?.joinCode ?? '', ...(state.host?.settings.giveNicknames && { ism: 'sayt' }) })}`;

  const kick = async (player: HostPlayer) => {
    setKicking(null);
    await run(kickOf(player), () => teacherApi.kick(gameId, player.id));
  };
  const cancel = async () => {
    setCancelling(false);
    if (await send('end')) onLeave();
  };

  return (
    <>
      <Stage background="lime" className={`lobby ${many ? 'lobby--kop' : ''}`} failure={failure}
        head={<p className="h2">Telefonda oching: <span className="lobby__url">{site}</span></p>}
        actions={<>
          <Button kind="link" busy={moving === 'end'} waiting={moving !== null} onClick={() => setCancelling(true)}>Bekor qilish</Button>
          <FullscreenButton />
          <SoundButton />
          <Button icon="gear" compact onClick={() => setSetting(true)}>Xona sozlamalari</Button>
          <LockButton state={state} controls={controls} />
          <Button kind="primary" iconEnd="right" network busy={moving === 'start'} waiting={moving !== null} disabled={!players.length}
            onClick={() => judgeWorking ? void send('start') : setWarning(true)}>O'yinni boshlash</Button>
        </>}>
        <div className="lobby__top"><div className="lobby__pin"><PinDisplay pin={pin} /></div><QrCard text={link} onOpen={() => setScanning(true)} /></div>
        <div className="row row--between lobby__info">
          <h1 className="h2" aria-live="polite">{players.length ? `${players.length} o'quvchi kirdi` : 'Hali hech kim kirmadi'}</h1>
          <div className="row">
            {locked ? <Sticker color="coral" icon="lock">Xona qulflangan, yangi o'quvchi kira olmaydi</Sticker>
              : hasCode && players.some(player => !player.ready) && <p className="row small strong"><Spinner />Shu belgi bor o'quvchida Python hali yuklanmoqda</p>}
            {/* Kod savoli bo'lmasa tekshiruvchining ham, Pythonning ham o'yinga aloqasi yo'q */}
            {hasCode && (judgeWorking ? <Badge tone="ok" icon="check">Tekshiruvchi ishlayapti</Badge>
              : <Sticker color="coral" icon="warn">Kod tekshiruvchi ishlamayapti</Sticker>)}
          </div>
        </div>
        {players.length ? (
          <div className={`chips ${many ? 'chips--many' : ''}`}>
            {players.map(player => <PlayerChip key={player.id} player={player} ready={player.ready || !hasCode} leaving={busy.includes(kickOf(player))} onKick={() => setKicking(player)} />)}
          </div>
        ) : <p className="lead">PIN kodni kiriting yoki QR kodni skaner qiling. Ismlar shu yerda chiqadi.</p>}
      </Stage>
      {setting && <SettingsPanel state={state} controls={controls} onClose={() => setSetting(false)} />}
      {scanning && (
        <Modal title={`${site}, PIN ${pinText(pin)}`} className="modal--qr" dismissable onClose={() => setScanning(false)}>
          <QrCode text={link} />
          <div className="modal__acts"><Button onClick={() => setScanning(false)}>Yopish</Button></div>
        </Modal>
      )}
      {kicking && (
        <Modal title={`${kicking.nickname} chiqarilsinmi?`} text="U o'yindan chiqadi. Boshqa taxallus bilan yana kirishi mumkin." onClose={() => setKicking(null)}>
          <div className="modal__acts">
            <Button kind="danger" network onClick={() => void kick(kicking)}>Chiqarish</Button><Button onClick={() => setKicking(null)}>Qoldirish</Button>
          </div>
        </Modal>
      )}
      {warning && (
        <Modal title="Kod tekshiruvchi ishlamayapti" onClose={() => setWarning(false)}
          text="Hozir boshlasangiz, javoblar tekshirilmasligi mumkin: ularga 0 ball beriladi, faqat seriya saqlanadi. Bir daqiqa kutib ko'ring yoki sayt egasiga xabar bering.">
          <div className="modal__acts">
            <Button kind="danger" network onClick={() => { setWarning(false); void send('start'); }}>Baribir boshlash</Button><Button onClick={() => setWarning(false)}>Kutish</Button>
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

/** Har o'quvchi alohida chiqariladi: bittasi kutayotganda boshqasini ham chiqarsa bo'ladi. */
const kickOf = (player: HostPlayer) => `kick:${player.id}`;

function PlayerChip({ player, ready, leaving, onKick }: { player: HostPlayer; ready: boolean; /** Chiqarilmoqda */ leaving: boolean; onKick(): void }) {
  const online = useOnline();
  return (
    <button type="button" className={`chip ${ready ? '' : 'chip--wait'}`} disabled={!online} aria-disabled={leaving || undefined} onClick={leaving ? undefined : onKick}
      aria-label={`${player.nickname}, ${ready ? 'tayyor' : 'Python yuklanmoqda'}. Chiqarish`}>
      {!ready && <span className="chip__state"><Spinner /></span>}<span>{player.nickname}</span><Icon name="x" className="icon--kick" />
    </button>
  );
}

function FullscreenButton() {
  const { supported, active, toggle } = useFullscreen();
  return supported && <Button icon={active ? 'shrink' : 'expand'} compact onClick={toggle}>{active ? 'Butun ekrandan chiqish' : 'Butun ekran'}</Button>;
}

function QrCode({ text }: { text: string }) {
  const { size, path } = useMemo(() => {
    const { modules } = createQr(text, { errorCorrectionLevel: 'M' });
    let path = '';
    modules.data.forEach((dark, i) => { if (dark) path += `M${i % modules.size} ${Math.floor(i / modules.size)}h1v1h-1z`; });
    return { size: modules.size, path };
  }, [text]);
  // Atrofida oq hoshiya bo'lmasa ayrim telefonlar o'qiy olmaydi
  return <svg viewBox={`-2 -2 ${size + 4} ${size + 4}`} shapeRendering="crispEdges" role="img" aria-label="O'yinga kirish uchun QR kod"><path d={path} /></svg>;
}

/** Bosilsa kattalashadi: orqa qatordan ham skaner qilinsin. */
function QrCard({ text, onOpen }: { text: string; onOpen(): void }) {
  return <button type="button" className="card qr" title="Kattalashtirish" onClick={onOpen}><QrCode text={text} /><span>Skaner qiling</span></button>;
}
