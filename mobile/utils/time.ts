/** 13:05 → "1:05 PM". Manual formatting: Intl support varies between phone JS engines. */
export function formatClock(input: string | Date): string {
  const d = typeof input === 'string' ? new Date(input) : input;
  const h = d.getHours();
  const m = String(d.getMinutes()).padStart(2, '0');
  return `${h % 12 === 0 ? 12 : h % 12}:${m} ${h < 12 ? 'AM' : 'PM'}`;
}

/** { min: 25, max: 35 } → "25–35 min" */
export function formatEtaRange(min: number, max: number): string {
  return `${min}–${max} min`;
}

/** Whole minutes from now until `input` (never negative), using a server-clock offset if given. */
export function minutesUntil(input: string | Date, now = Date.now()): number {
  const t = typeof input === 'string' ? new Date(input).getTime() : input.getTime();
  return Math.max(0, Math.ceil((t - now) / 60_000));
}

/** 125 → "2:05" */
export function formatCountdown(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "23 Nov, 2026 13:56" for order history. 24-hour clock, like the receipt. */
export function formatOrderDate(input: string | Date): string {
  const d = typeof input === 'string' ? new Date(input) : input;
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${String(d.getDate()).padStart(2, '0')} ${MONTHS[d.getMonth()]}, ${d.getFullYear()} ${hh}:${mm}`;
}
