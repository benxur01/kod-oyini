import type { GameSettings } from '../api/types';
import type { GameState } from '../game/model';
import { Button } from '../ui/controls';
import { Notice } from '../ui/display';
import { Modal } from '../ui/Modal';
import { useOnline } from '../ui/surface';
import type { Controls } from './GamePage';
import { changeSettings } from './rooms';

const OPTIONS: readonly { name: keyof GameSettings; title: string; text: string }[] = [
  { name: 'showText', title: "Savol matnini telefonda ko'rsatish", text: "O'chirilsa, test savolida telefonda faqat A, B, C, D tugmalari chiqadi. Kod savolining sharti doim ko'rinadi." },
  { name: 'shuffleTasks', title: 'Savollar tartibini aralashtirish', text: "Tartib o'yin boshlanganda tanlanadi." },
  { name: 'shuffleAnswers', title: 'Javoblar tartibini aralashtirish', text: "Proyektor va hamma telefonda bir xil. To'g'ri yoki noto'g'ri savoliga tegmaydi." },
  { name: 'autoplay', title: 'Avtomatik davom etish', text: "Natija va reytingdan keyin o'yin o'zi davom etadi. O'yin paytida ham o'chirsa bo'ladi." },
  { name: 'giveNicknames', title: 'Taxallusni sayt beradi', text: "Masalan, Tezkor Lochin. O'quvchi o'zi yozolmaydi. Kirib bo'lganlarning ismi qoladi." },
];

/** Lobbidagi sozlamalar, o'ng chekkadan chiqadi. Har o'zgarish shu zahoti saqlanadi. */
export function SettingsPanel({ state: { gameId, host }, controls: { busy, failure, run }, onClose }: { state: GameState; controls: Controls; onClose(): void }) {
  const online = useOnline();
  if (!host) return null;
  const { settings } = host;
  // Hammasi birga yuboriladi: oldingisi ekranga chiqmaguncha keyingisi uni eskisiga qaytarib qo'yardi
  const saving = busy.includes('settings');
  return (
    <Modal title="Xona sozlamalari" className="modal--ong" dismissable onClose={onClose}>
      <div className="sozlama" aria-busy={saving}>
        {OPTIONS.map(({ name, title, text }) => (
          <label key={name} className="sozlama__band">
            <span><b>{title}</b><span className="sozlama__matn" id={`sozlama-${name}`}>{text}</span></span>
            <input type="checkbox" role="switch" className="kalit" checked={settings[name]} aria-checked={settings[name]} disabled={!online} aria-disabled={saving || undefined} aria-label={title} aria-describedby={`sozlama-${name}`}
              onChange={event => void run('settings', () => changeSettings(gameId, { ...settings, [name]: event.target.checked }))} />
          </label>
        ))}
        {failure && <Notice tone="bad">{failure}</Notice>}
        <p className="small strong">Tanlovingiz keyingi xonalar uchun ham eslab qolinadi.</p>
      </div>
      <div className="modal__acts"><Button onClick={onClose}>Tayyor</Button></div>
    </Modal>
  );
}
