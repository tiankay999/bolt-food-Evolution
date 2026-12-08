import type { LatLng, OrderStatus, Pesewas } from '../types/domain';
import { distanceKm } from './geo';

/**
 * FR-1 order rules as pure functions. The routes enforce them; GET /orders/:id returns
 * their results so the app can enable/disable actions and explain why.
 */
export const ORDER_RULES = {
  /** FR-1.3: free cancel once the promised ETA is this many minutes past. */
  freeCancelGraceMinutes: 10,
  /** FR-1.4: address can change while the courier is farther than this from the original address. */
  addressChangeMinKm: 1,
  /** FR-1.6: the customer has this long to accept or cancel a branch change. */
  branchDecisionSeconds: 180,
} as const;

export interface RuleResult {
  allowed: boolean;
  /** Why not, in words for the customer. */
  reason?: string;
  /** For time-based rules: when it becomes allowed. */
  unlocksAt?: Date;
}

const FINISHED: OrderStatus[] = ['delivered', 'cancelled'];
const WITH_COURIER: OrderStatus[] = ['picked_up', 'arriving'];
const BEFORE_READY: OrderStatus[] = ['placed', 'accepted', 'preparing'];

function finishedReason(status: OrderStatus): RuleResult | null {
  if (status === 'delivered') return { allowed: false, reason: 'This order has been delivered.' };
  if (status === 'cancelled') return { allowed: false, reason: 'This order was cancelled.' };
  return null;
}

/** FR-1.3: free cancel only if the order is not picked up AND now > promised ETA + 10 min. */
export function canCancelFree(order: { status: OrderStatus; promisedEta?: Date | null; eta?: Date | null }, now: Date): RuleResult {
  const done = finishedReason(order.status);
  if (done) return done;
  if (WITH_COURIER.includes(order.status)) {
    return { allowed: false, reason: 'Your courier already has your food, so it can no longer be cancelled.' };
  }
  const promised = order.promisedEta ?? order.eta;
  if (!promised) return { allowed: false, reason: 'No delivery time yet.' };

  const unlocksAt = new Date(promised.getTime() + ORDER_RULES.freeCancelGraceMinutes * 60_000);
  if (now.getTime() > unlocksAt.getTime()) return { allowed: true };
  return {
    allowed: false,
    reason: `Free cancellation opens if your order is more than ${ORDER_RULES.freeCancelGraceMinutes} minutes late.`,
    unlocksAt,
  };
}

/** FR-1.4: change address only while the courier is more than 1 km from the original address. */
export function canChangeAddress(
  order: { status: OrderStatus; address: LatLng; originalAddress?: LatLng | null },
  courierLocation: LatLng | null,
): RuleResult {
  const done = finishedReason(order.status);
  if (done) return done;
  if (!courierLocation) return { allowed: true }; // no courier on the way yet

  const km = distanceKm(courierLocation, order.originalAddress ?? order.address);
  if (km > ORDER_RULES.addressChangeMinKm) return { allowed: true };
  return { allowed: false, reason: 'Your courier is less than 1 km away, so the address can no longer change.' };
}

export type ChatThread = 'restaurant' | 'courier';

/** FR-1.1 / 1.2: restaurant chat until the food is ready; courier chat from pick-up until delivered. */
export function canChat(order: { status: OrderStatus }, thread: ChatThread): RuleResult {
  if (thread === 'restaurant') {
    if (BEFORE_READY.includes(order.status)) return { allowed: true };
    if (order.status === 'cancelled') return { allowed: false, reason: 'This order was cancelled.' };
    return { allowed: false, reason: 'Restaurant chat closes once your food is ready.' };
  }
  if (WITH_COURIER.includes(order.status)) return { allowed: true };
  const done = finishedReason(order.status);
  if (done) return done;
  return { allowed: false, reason: 'Courier chat opens when your courier picks up the food.' };
}

// ---- FR-1.6 Branch change ----

export interface BranchChange {
  fromBranchId: string;
  toBranchId: string;
  newEta: Date;
  expiresAt: Date;
  status: 'pending' | 'accepted' | 'cancelled' | 'expired';
}

/** A branch change can only be proposed before the food is ready, and one at a time. */
export function canStartBranchChange(order: { status: OrderStatus; branchChange?: { status: string } | null }): RuleResult {
  if (!BEFORE_READY.includes(order.status)) {
    return { allowed: false, reason: 'The branch can only change before the food is ready.' };
  }
  if (order.branchChange?.status === 'pending') return { allowed: false, reason: 'A branch change is already waiting for an answer.' };
  return { allowed: true };
}

export function proposeBranchChange(fromBranchId: string, toBranchId: string, newEta: Date, now: Date): BranchChange {
  return {
    fromBranchId,
    toBranchId,
    newEta,
    expiresAt: new Date(now.getTime() + ORDER_RULES.branchDecisionSeconds * 1000),
    status: 'pending',
  };
}

/** Whether a pending branch change is still open, has run out (auto-cancel), or isn't pending. */
export function branchChangeState(change: { status: string; expiresAt: Date } | null | undefined, now: Date) {
  if (!change || change.status !== 'pending') return 'none' as const;
  return now.getTime() >= change.expiresAt.getTime() ? ('expired' as const) : ('pending' as const);
}

/** Full refund to the original payment method (FR-1.6 auto-cancel, FR-4.6 default). */
export function fullRefund(total: Pesewas, reason: string, now: Date) {
  return { amount: total, method: 'original' as const, status: 'completed' as const, reason, issuedAt: now };
}
