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
