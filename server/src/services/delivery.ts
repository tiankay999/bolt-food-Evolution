import type { OrderStatus } from '../types/domain';
import { verifyPin } from './pin';

/**
 * FR-3 proof of delivery, as pure rules the routes enforce.
 * - 3.2 the courier enters the customer's 4-digit PIN (single use)
 * - 3.3 fallback: a photo at the door
 * - 3.4 every item ticked before the restaurant can mark the order ready
 * - 3.5 never delivered without a valid PIN or a photo (also enforced on the Order model)
 */
export const PIN_RULES = {
  /** Wrong entries before the PIN locks; the courier then has to use a photo. */
  maxAttempts: 5,
} as const;

/** The courier has the food: the only time delivery can be proven. */
export const HANDOVER_STATUSES: OrderStatus[] = ['picked_up', 'arriving'];

type PinOrder = {
  status: OrderStatus;
  pinHash?: string | null;
  pinUsedAt?: Date | null;
  pinAttempts?: number | null;
};

export type PinCheck =
  | { ok: true }
  | { ok: false; reason: string; code: 'not_ready' | 'used' | 'locked' | 'format' | 'wrong'; attemptsLeft?: number };

export function attemptsLeft(order: PinOrder) {
  return Math.max(0, PIN_RULES.maxAttempts - (order.pinAttempts ?? 0));
}

/** Everything that would refuse a PIN before comparing it. */
export function pinBlocked(order: PinOrder): Extract<PinCheck, { ok: false }> | null {
  if (order.pinUsedAt || order.status === 'delivered') {
    return { ok: false, code: 'used', reason: 'This PIN has already been used: the order is delivered.' };
  }
  if (!HANDOVER_STATUSES.includes(order.status)) {
    return { ok: false, code: 'not_ready', reason: 'The PIN can be entered once you have picked up the food.' };
  }
  if (!order.pinHash) return { ok: false, code: 'locked', reason: 'This order has no PIN. Take a proof photo instead.' };
  if (attemptsLeft(order) === 0) {
    return { ok: false, code: 'locked', reason: 'Too many wrong PINs. Take a proof photo at the door instead.' };
  }
  return null;
}

/** Compares the PIN. The caller records a wrong attempt or the success. */
export async function checkPin(order: PinOrder, pin: unknown): Promise<PinCheck> {
  const blocked = pinBlocked(order);
  if (blocked) return blocked;
  if (typeof pin !== 'string' || !/^\d{4}$/.test(pin)) {
    return { ok: false, code: 'format', reason: 'The PIN is 4 digits.' };
  }
  if (await verifyPin(pin, order.pinHash!)) return { ok: true };
  const left = attemptsLeft(order) - 1;
  return {
    ok: false,
    code: 'wrong',
    attemptsLeft: left,
    reason:
      left > 0
        ? `Wrong PIN. ${left} ${left === 1 ? 'try' : 'tries'} left.`
        : 'Wrong PIN. The PIN is now locked: take a proof photo at the door instead.',
  };
}

/** FR-3.3: a proof photo is accepted while the courier has the food. */
export function canUploadProof(order: { status: OrderStatus }) {
  if (order.status === 'delivered') return { allowed: false, reason: 'This order is already delivered.' };
  if (!HANDOVER_STATUSES.includes(order.status)) {
    return { allowed: false, reason: 'A proof photo can be taken once you have picked up the food.' };
  }
  return { allowed: true };
}

/** FR-3.4: every item must be ticked before "Mark ready". */
export function canMarkReady(order: { status: OrderStatus; items: { checked?: boolean | null }[] }) {
  if (!['accepted', 'preparing'].includes(order.status)) {
    const reason =
      order.status === 'placed'
        ? 'Accept the order before marking it ready.'
        : `This order is already ${order.status.replace('_', ' ')}.`;
    return { allowed: false, reason };
  }
  const left = order.items.filter((i) => !i.checked).length;
  if (left > 0) return { allowed: false, reason: `Tick every item first: ${left} still unchecked.` };
  return { allowed: true };
}

/** The restaurant may tick items while it is still preparing. */
export function canEditChecklist(order: { status: OrderStatus }) {
  return ['placed', 'accepted', 'preparing'].includes(order.status);
}
