import { useState } from 'react';
import type { HostPlayer } from '../api/types';
import type { GameState } from '../game/model';
import { Button, IconButton } from '../ui/controls';
import { Notice } from '../ui/display';
import { Icon } from '../ui/Icon';
import { Modal } from '../ui/Modal';
import { teacherApi } from './api';
import type { Controls } from './GamePage';

/**
 * O'yin ketayotganda o'quvchilar ro'yxati: chiqarish va qulf. Proyektorda ham ko'rinadi, shuning uchun bu yerda faqat
 * taxallus turadi: kod, javob, ball va kim yuborgani yo'q.
 */
export function PlayersDialog({ state, controls, onClose }: { state: GameState; controls: Controls; onClose(): void }) {
  const [chosen, setChosen] = useState<ReadonlySet<string>>(new Set());
  const [asking, setAsking] = useState<HostPlayer[] | null>(null);
  const { gameId, locked } = state;
  const { busy, failure, run } = controls;
  const players = state.host?.players ?? [];
  // Tanlangan o'quvchi shu orada boshqa oynadan chiqarilgan bo'lishi mumkin.
  const selected = players.filter(player => chosen.has(player.id));

  const toggle = (ids: string[], on: boolean) => {
    const next = new Set(chosen);
    ids.forEach(id => on ? next.add(id) : next.delete(id));
    setChosen(next);
  };
  const remove = async (gone: HostPlayer[]) => {
    setAsking(null);
    const ids = gone.map(player => player.id);
    if (await run(`kick:${ids.join()}`, () => teacherApi.kickAll(gameId, ids))) setChosen(new Set());
  };

  if (asking) {
    const [first] = asking;
    return (
      <Modal key="savol" title={asking.length === 1 ? `${first!.nickname} chiqarilsinmi?` : `${asking.length} o'quvchi chiqarilsinmi?`}
        text="O'yindan chiqadi, ball va javoblari hisobga kirmaydi. Shu taxallus bilan qayta kirib bo'lmaydi." onClose={() => setAsking(null)}>
        <div className="modal__acts">
          <Button kind="danger" network onClick={() => void remove(asking)}>Chiqarish</Button><Button onClick={() => setAsking(null)}>Qoldirish</Button>
        </div>
      </Modal>
    );
  }
  return (
    <Modal key="royxat" title={`O'quvchilar: ${players.length}`} wide onClose={onClose}>
      <div className="modal__form roster">
        {players.length ? (
          <div className="picker" role="group" aria-label="O'quvchilar ro'yxati" tabIndex={-1}>
            <label className="picker__row picker__head">
              <input type="checkbox" checked={selected.length === players.length}
                ref={box => { if (box) box.indeterminate = selected.length > 0 && selected.length < players.length; }}
                onChange={() => toggle(players.map(player => player.id), selected.length < players.length)} />
              <span>Hammasi</span><span className="picker__count">{selected.length} / {players.length}</span>
            </label>
            <ul className="roster__list">
              {players.map(player => (
                <li key={player.id} className="roster__row">
                  <label className="picker__row">
                    <input type="checkbox" checked={chosen.has(player.id)} onChange={event => toggle([player.id], event.target.checked)} />
                    <span className="roster__name">{player.nickname}</span>
                    {!player.connected && <span className="roster__off" title="Uzilgan"><Icon name="offline" /><span className="sr">Uzilgan</span></span>}
                  </label>
                  <IconButton icon="x" network label={`${player.nickname}: chiqarish`} onClick={() => setAsking([player])} />
                </li>
              ))}
            </ul>
          </div>
        ) : <p className="lead">Hozir o'yinda hech kim yo'q.</p>}
        {failure ? <Notice tone="bad">{failure}</Notice>
          : <p className="small strong" role="status">{locked ? "Xona qulflangan: yangi o'quvchi kira olmaydi." : "Xona ochiq: PIN bilan hali ham kirish mumkin."}</p>}
        <div className="modal__acts">
          <Button kind="danger" network busy={busy.some(name => name.startsWith('kick:'))} disabled={!selected.length} onClick={() => setAsking(selected)}>
            {selected.length ? `Chiqarish (${selected.length})` : 'Chiqarish'}
          </Button>
          <LockButton state={state} controls={controls} />
          <Button onClick={onClose}>Yopish</Button>
        </div>
      </div>
    </Modal>
  );
}

export function LockButton({ state: { gameId, locked }, controls: { busy, run } }: { state: GameState; controls: Controls }) {
  return (
    <Button icon={locked ? 'unlock' : 'lock'} network busy={busy.includes('lock')} aria-pressed={locked}
      onClick={() => void run('lock', () => teacherApi.lock(gameId, !locked))}>
      {locked ? 'Qulfni ochish' : 'Xonani qulflash'}
    </Button>
  );
}
