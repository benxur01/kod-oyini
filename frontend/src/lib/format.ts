/** 9310 -> "9 310" (bo'linmaydigan probel) */
export const number = (n: number): string => String(n).replace(/\B(?=(\d{3})+$)/g, '\u00a0');

/** "482913" -> "482 913" */
export const pinText = (pin: string): string => pin.length > 3 ? `${pin.slice(0, 3)} ${pin.slice(3)}` : pin;

export const pinDigits = (text: string): string => text.replace(/\D/g, '').slice(0, 6);

/** 84000 -> "1:24" */
export function clockText(ms: number): string {
  const seconds = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

const MONTHS = ['yanvar', 'fevral', 'mart', 'aprel', 'may', 'iyun', 'iyul', 'avgust', 'sentabr', 'oktabr', 'noyabr', 'dekabr'];

/** "22-dekabr", boshqa yilda "22-dekabr 2025" */
const calendarDay = (date: Date, year: boolean) => `${date.getDate()}-${MONTHS[date.getMonth()]}${year ? ` ${date.getFullYear()}` : ''}`;

/** "29-dekabr 2026" */
export const fullDate = (iso: string): string => calendarDay(new Date(iso), true);

const twoDigits = (n: number) => String(n).padStart(2, '0');

/** "14:32", bugun bo'lmasa kuni bilan: "22-dekabr, 14:32" */
export function timeText(iso: string, now = new Date()): string {
  const date = new Date(iso);
  const time = `${twoDigits(date.getHours())}:${twoDigits(date.getMinutes())}`;
  return date.toDateString() === now.toDateString() ? time : `${calendarDay(date, date.getFullYear() !== now.getFullYear())}, ${time}`;
}

/** "bugun", "kecha", "22-dekabr", boshqa yilda "22-dekabr 2025" */
export function dayText(iso: string, now = new Date()): string {
  const date = new Date(iso);
  const midnight = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const days = Math.round((midnight(now) - midnight(date)) / 86_400_000);
  if (days === 0) return 'bugun';
  if (days === 1) return 'kecha';
  return calendarDay(date, date.getFullYear() !== now.getFullYear());
}
