import type { Pesewas } from '@/types/domain';

/**
 * Formats integer pesewas for display: 4000 → "GH¢40.00", -500 → "−GH¢5.00".
 * Money is never stored or computed as cedis in the app; this is display only.
 */
export function formatMoney(pesewas: Pesewas, opts: { signed?: boolean } = {}): string {
  const value = Math.round(pesewas);
  const abs = Math.abs(value);
  // Manual thousands separator: Intl support varies between JS engines on phones.
  const cedis = String(Math.floor(abs / 100)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const pes = String(abs % 100).padStart(2, '0');
  const amount = `GH¢${cedis}.${pes}`;

  if (value < 0) return `−${amount}`; // U+2212 minus, matches the Figma "−GH¢5"
  if (opts.signed && value > 0) return `+${amount}`;
  return amount;
}
