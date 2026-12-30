import type { CSSProperties, ReactNode } from 'react';
import { number, pinText } from '../lib/format';
import { Icon, Spinner, type IconName } from './Icon';
import { useOnline } from './surface';

export function Page({ children, className = '', banner, style }:
  { children: ReactNode; className?: string; banner?: string; style?: CSSProperties | undefined }) {
  const online = useOnline();
  return <div className={`page ${className}`} style={style}>{!online && <ConnectionBanner text={banner} />}{children}</div>;
}

export function ConnectionBanner({ text = 'Internet uzildi. Qayta ulanmoqda' }: { text?: string | undefined }) {
  return <div className="offline" role="status" aria-live="polite"><Spinner /><span>{text}</span></div>;
}

export function Logo({ big = false }: { big?: boolean }) {
  return <span className={`logo ${big ? 'logo--big' : ''}`} role="img" aria-label="Kod o'yini"><b>Kod</b><span>o'yini</span></span>;
}

export function Sticker({ children, color, icon, className = '' }:
  { children: ReactNode; color?: 'lime' | 'yellow' | 'sky' | 'coral'; icon?: IconName; className?: string }) {
  return <span className={`sticker ${color ? `sticker--${color}` : ''} ${className}`}>{icon && <Icon name={icon} />}{children}</span>;
}

export function CodeSticker({ children, className = '' }: { children: string; className?: string }) {
  return <span className={`sticker sticker--code ${className}`} aria-hidden="true">{children}</span>;
}

export function Badge({ children, tone, icon }: { children: ReactNode; tone?: 'ok' | 'bad' | 'part' | 'sky' | undefined; icon?: IconName | undefined }) {
  return <span className={`badge ${tone ? `badge--${tone}` : ''}`}>{icon && <Icon name={icon} />}{children}</span>;
}

type Tone = 'info' | 'ok' | 'bad' | 'warn';
const TONE_ICONS = { info: 'info', ok: 'check', bad: 'alert', warn: 'warn' } as const satisfies Record<Tone, IconName>;

export function Notice({ children, tone = 'info' }: { children: ReactNode; tone?: Tone }) {
  return <div className={`notice notice--${tone}`} role={tone === 'bad' ? 'alert' : 'status'}><Icon name={TONE_ICONS[tone]} /><span>{children}</span></div>;
}

export function Toast({ children, tone = 'info' }: { children: ReactNode; tone?: Tone }) {
  return (
    <div className={`toast toast--${tone}`} role={tone === 'bad' ? 'alert' : 'status'}>
      <span className="toast__icon"><Icon name={TONE_ICONS[tone]} /></span><span>{children}</span>
    </div>
  );
}

export function EmptyState({ icon = 'alert', title, text, busy = false, error = false, children }:
  { icon?: IconName; title: string; text?: string; busy?: boolean; error?: boolean; children?: ReactNode }) {
  return (
    <div className="empty" role={error ? 'alert' : busy ? 'status' : undefined}>
      <div className="empty__art" style={error ? { background: 'var(--coral)' } : undefined}>{busy ? <Spinner /> : <Icon name={icon} />}</div>
      <h2 className="h2">{title}</h2>
      {text && <p className="lead">{text}</p>}
      {children && <div className="empty__acts">{children}</div>}
    </div>
  );
}

export function Skeleton({ width, height }: { width: string; height: string }) {
  return <span className="skel" style={{ width, height }} />;
}

export function PinDisplay({ pin, small = false }: { pin: string; small?: boolean }) {
  return (
    <div className={`ticket ${small ? 'pin--small' : 'ticket--tilt'}`}>
      <p className="pin__label">{small ? 'PIN' : "O'yin PIN kodi"}</p><p className="pin__code">{pinText(pin)}</p>
    </div>
  );
}

export function RankMove({ by }: { by: number }) {
  if (by > 0) return <span className="move move--up"><Icon name="up" />{by} pog'ona yuqori</span>;
  if (by < 0) return <span className="move move--down"><Icon name="down" />{-by} pog'ona past</span>;
  return <span className="move"><Icon name="minus" />O'zgarmadi</span>;
}

/** Har katak bitta o'quvchi: parts = [[soni, sinfi], ...] */
export function Cells({ parts, total }: { parts: [count: number, className: string][]; total: number }) {
  const filled = parts.flatMap(([count, className]) => Array.from({ length: count }, () => className));
  const cells = Array.from({ length: Math.max(total, 1) }, (_, i) => filled[i] ?? '');
  return (
    <div className="cells" aria-hidden="true" style={{ gridTemplateColumns: `repeat(${cells.length}, minmax(0, 1fr))` }}>
      {cells.map((className, i) => <i key={i} className={className} />)}
    </div>
  );
}

const CONFETTI_COLORS = ['--coral', '--yellow', '--sky', '--white', '--ok'];
/** Har safar bir xil "tasodifiy" joy: qayta chizilganda sakramaydi. */
const scatter = (x: number) => { const y = Math.sin(x) * 43758.5; return (y - Math.floor(y)) * 100; };

export function Confetti({ count = 70 }: { count?: number }) {
  return (
    <div className="confetti" aria-hidden="true">
      {Array.from({ length: count }, (_, i) => (
        <i key={i} style={{
          left: `${scatter(i * 12.99 + 1).toFixed(1)}%`, top: `${(scatter(i * 78.23 + 2) * 0.9).toFixed(1)}%`,
          rotate: `${(i * 47) % 180}deg`, background: `var(${CONFETTI_COLORS[i % 5]})`, animationDelay: `${(i % 12) * 60}ms`,
        } as CSSProperties} />
      ))}
    </div>
  );
}

export function CountNumber({ value }: { value: number }) {
  // key: raqam almashganda paydo bo'lish harakati qaytadan boshlanadi
  return <div key={value} className={`count__num count__num--${value}`} role="timer" aria-live="assertive">{value}</div>;
}

export const points = (n: number) => `${number(n)} ball`;
