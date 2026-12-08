/**
 * All fee rules live here (one place, as the brief requires). Amounts are integer pesewas.
 * FR-6 (service fee, VAT & levies, discounts, free-delivery threshold) extends this file later.
 */
export const pricing = {
  delivery: {
    /** Flat part of the delivery fee. */
    baseFee: 700,
    /** Added per km between the branch and the customer. */
    perKm: 200,
    minFee: 800,
    maxFee: 2500,
    /** Fees are rounded up to the nearest 50 pesewas. */
    roundTo: 50,
  },
} as const;

/** Delivery fee for a branch→customer distance. */
export function deliveryFeeFor(distanceKm: number): number {
  const d = pricing.delivery;
  const raw = d.baseFee + d.perKm * Math.max(0, distanceKm);
  const rounded = Math.ceil(raw / d.roundTo) * d.roundTo;
  return Math.min(d.maxFee, Math.max(d.minFee, rounded));
}
