import type { LatLng } from '../types/domain';
import { ETA_RULES, predictPrepMinutes, travelMinutes } from './eta';
import { distanceKm } from './geo';

/**
 * FR-2 Smart courier dispatch.
 * 2.1 Predicted prep time = average of the restaurant's recent prep history.
 * 2.2 Assign the courier late enough that they don't wait long at the restaurant,
 *     but early enough to arrive no more than 5 minutes after the food is ready.
 */
export const DISPATCH_RULES = {
  /** A courier may reach the restaurant at most this long after the food is ready. */
  maxArrivalAfterReadyMinutes: 5,
} as const;

export { predictPrepMinutes };

export interface DispatchPlan {
  readyAt: Date;
  /** When to assign a courier. Never before the order was placed. */
  dispatchAt: Date;
  courierArrivesAt: Date;
  /** False when even an immediate dispatch can't meet "≤ ready + 5 min" (courier too far). */
  withinTarget: boolean;
}

/**
 * @param minuteMs length of one simulated minute in ms (60 000 in real time).
 */
export function planDispatch(
  { placedAt, prepMinutes, travelToBranchMinutes }: { placedAt: Date; prepMinutes: number; travelToBranchMinutes: number },
  minuteMs = 60_000,
): DispatchPlan {
  const t0 = placedAt.getTime();
  const readyAt = t0 + prepMinutes * minuteMs;
  // Aim to arrive exactly when the food is ready: no waiting, well inside the 5-minute window.
  const dispatchAt = Math.max(t0, readyAt - travelToBranchMinutes * minuteMs);
  const courierArrivesAt = dispatchAt + travelToBranchMinutes * minuteMs;
  const latest = readyAt + DISPATCH_RULES.maxArrivalAfterReadyMinutes * minuteMs;

  return {
    readyAt: new Date(readyAt),
    dispatchAt: new Date(dispatchAt),
    courierArrivesAt: new Date(courierArrivesAt),
    withinTarget: courierArrivesAt <= latest,
  };
}

export interface CourierCandidate {
  id: string;
  location: LatLng;
  available: boolean;
}

/** The nearest available courier to the branch, with their travel time, or null if none is free. */
export function chooseCourier<T extends CourierCandidate>(couriers: T[], branch: LatLng) {
  let best: { courier: T; km: number; minutes: number } | null = null;
  for (const c of couriers) {
    if (!c.available) continue;
    const km = distanceKm(c.location, branch);
    if (!best || km < best.km) best = { courier: c, km, minutes: travelMinutes(km) };
  }
  return best;
}

/** Delivery time: food ready and courier at the branch, then the ride to the customer and handover. */
export function deliveryEta(
  { readyAt, courierAtBranchAt, branchToCustomerKm }: { readyAt: Date; courierAtBranchAt: Date; branchToCustomerKm: number },
  minuteMs = 60_000,
): Date {
  const leave = Math.max(readyAt.getTime(), courierAtBranchAt.getTime());
  return new Date(leave + (travelMinutes(branchToCustomerKm) + ETA_RULES.handoverMinutes) * minuteMs);
}
