/**
 * Delivery-time estimates. FR-2.1: predicted prep time = average of the last N orders.
 * The full dispatch logic (FR-2.2) builds on these later.
 */
export const ETA_RULES = {
  /** How many recent orders the prep prediction averages over. */
  prepSampleSize: 10,
  /** Used when a restaurant has no history yet. */
  defaultPrepMinutes: 15,
  /** Roads are longer than straight lines. */
  roadFactor: 1.3,
  /** Average courier speed in Accra traffic. */
  courierKmh: 22,
  /** Parking, pickup, handover. */
  handoverMinutes: 3,
  /** Width of the range shown to customers ("25–35 min"). */
  rangeMinutes: 10,
} as const;

export function predictPrepMinutes(history: number[]): number {
  const recent = history.slice(-ETA_RULES.prepSampleSize);
  if (!recent.length) return ETA_RULES.defaultPrepMinutes;
  return Math.round(recent.reduce((a, b) => a + b, 0) / recent.length);
}

export function travelMinutes(distanceKm: number): number {
  return Math.ceil(((distanceKm * ETA_RULES.roadFactor) / ETA_RULES.courierKmh) * 60);
}

/** "25–35 min" style estimate for a restaurant list. */
export function estimateDelivery(prepHistory: number[], distanceKm: number) {
  const prepMinutes = predictPrepMinutes(prepHistory);
  const min = prepMinutes + travelMinutes(distanceKm) + ETA_RULES.handoverMinutes;
  return { prepMinutes, minMinutes: min, maxMinutes: min + ETA_RULES.rangeMinutes };
}
