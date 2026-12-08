/**
 * All fee and discount rules live here (one place, as the brief requires).
 * Amounts are integer pesewas (GH¢1 = 100). Percentages are basis points (1% = 100 bps)
 * so every calculation stays in integers.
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
    /** Food total (before discounts) at which delivery becomes free (FR-6.2). */
    freeDeliveryThreshold: 10000,
  },

  service: {
    /** Platform service fee: 5% of the food total, within min/max. */
    rateBps: 500,
    minFee: 200,
    maxFee: 1000,
  },

  /**
   * VAT 15% + NHIL 2.5% + GETFund levy 2.5% = 20%, charged on the platform's fees
   * (delivery + service). Menu prices already include the restaurant's own taxes.
   */
  vatAndLevies: {
    rateBps: 2000,
  },

  discounts: {
    /** FR-6.3: automatic for customers with student status. */
    student: {
      label: 'Student discount (10%)',
      rateBps: 1000,
      maxAmount: 1500,
    },
    /** FR-6.3: every 3rd order (the customer's 3rd, 6th, 9th…) gets a fixed reward. */
    loyalty: {
      label: 'Loyalty reward (every 3rd order)',
      everyNthOrder: 3,
      amount: 1000,
    },
  },
} as const;

/** `rateBps` of `amount`, rounded to the nearest pesewa. */
export function percentOf(amount: number, rateBps: number): number {
  return Math.round((amount * rateBps) / 10_000);
}

/** Delivery fee for a branch→customer distance, before any free-delivery waiver. */
export function deliveryFeeFor(distanceKm: number): number {
  const d = pricing.delivery;
  const raw = d.baseFee + d.perKm * Math.max(0, distanceKm);
  const rounded = Math.ceil(raw / d.roundTo) * d.roundTo;
  return Math.min(d.maxFee, Math.max(d.minFee, rounded));
}
