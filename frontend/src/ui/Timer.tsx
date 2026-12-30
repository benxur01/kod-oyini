import { clockText } from '../lib/format';

export const LAST_SECONDS = 10_000;

const LENGTH = 2 * Math.PI * 15;

/** Telefon taymeri: halqa. left va total millisekundda. */
export function TimerRing({ left, total }: { left: number; total: number }) {
  const last = left <= LAST_SECONDS;
  const text = clockText(left);
  const part = Math.min(1, Math.max(0, left / total));
  return (
    <div className={`ring ${last ? 'ring--last' : ''}`} role="timer" aria-label={`Qolgan vaqt ${text}`}>
      <svg viewBox="0 0 40 40" aria-hidden="true">
        <circle className="ring__track" cx="20" cy="20" r="15" />
        <circle className="ring__bg" cx="20" cy="20" r="15" />
        <circle className="ring__val" cx="20" cy="20" r="15" strokeDasharray={`${(LENGTH * part).toFixed(1)} ${LENGTH.toFixed(1)}`} />
      </svg>
      <span className="ring__txt"><span className="ring__time">{text}</span>{last && <span className="ring__cue">Shoshiling</span>}</span>
    </div>
  );
}

/** Proyektor taymeri. done: savol yopilgan, javoblar tekshirilmoqda. */
export function TimerBar({ left, total, done }: { left: number; total: number; done: boolean }) {
  const last = !done && left <= LAST_SECONDS;
  const text = done ? 'Vaqt tugadi' : clockText(left);
  const percent = Math.min(100, Math.max(0, left / total * 100));
  return (
    <div className={`timer-bar ${done ? 'timer-bar--done' : last ? 'timer-bar--last' : ''}`} role="timer" aria-label={done ? text : `Qolgan vaqt ${text}`}>
      <span className="timer-bar__fill" style={{ width: `${percent}%` }} />
      <span className="timer-bar__time">{text}</span>
      {last && <span className="timer-bar__cue">Oxirgi soniyalar, javobni yuboring</span>}
    </div>
  );
}
