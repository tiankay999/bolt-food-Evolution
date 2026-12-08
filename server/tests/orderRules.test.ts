import {
  branchChangeState,
  canCancelFree,
  canChangeAddress,
  canChat,
  canStartBranchChange,
  fullRefund,
  ORDER_RULES,
  proposeBranchChange,
} from '../src/services/orderRules';
import type { OrderStatus } from '../src/types/domain';

const min = 60_000;
const promised = new Date('2026-12-08T12:00:00Z');
const at = (minutesAfterPromise: number) => new Date(promised.getTime() + minutesAfterPromise * min);

describe('canCancelFree (FR-1.3)', () => {
  const order = (status: OrderStatus) => ({ status, promisedEta: promised });

  it('is locked until the order is more than 10 minutes late, and says when it unlocks', () => {
    const r = canCancelFree(order('preparing'), at(5));
    expect(r.allowed).toBe(false);
    expect(r.unlocksAt).toEqual(at(10));
    expect(r.reason).toMatch(/10 minutes late/);
  });

  it('is still locked at exactly +10 min (rule is strictly greater)', () => {
    expect(canCancelFree(order('ready'), at(10)).allowed).toBe(false);
  });

  it('unlocks after +10 min while not picked up', () => {
    for (const s of ['placed', 'accepted', 'preparing', 'ready'] as const) {
      expect(canCancelFree(order(s), at(10.1))).toEqual({ allowed: true });
    }
  });

  it('never allows once the courier has the food', () => {
    for (const s of ['picked_up', 'arriving'] as const) {
      const r = canCancelFree(order(s), at(60));
      expect(r.allowed).toBe(false);
      expect(r.unlocksAt).toBeUndefined();
    }
  });

  it('refuses finished orders and orders without a time', () => {
    expect(canCancelFree(order('delivered'), at(60)).reason).toMatch(/delivered/);
    expect(canCancelFree(order('cancelled'), at(60)).reason).toMatch(/cancelled/);
    expect(canCancelFree({ status: 'placed' }, at(60)).allowed).toBe(false);
  });

  it('falls back to eta when there is no promisedEta', () => {
    expect(canCancelFree({ status: 'placed', eta: promised }, at(11)).allowed).toBe(true);
  });
});

describe('canChangeAddress (FR-1.4)', () => {
  const home = { lat: 5.6492, lng: -0.1874 };
  const order = { status: 'picked_up' as OrderStatus, address: home, originalAddress: home };
  // ~0.011° latitude ≈ 1.22 km
  const far = { lat: home.lat + 0.011, lng: home.lng };
  const near = { lat: home.lat + 0.008, lng: home.lng }; // ≈ 0.89 km

  it('allows while no courier is on the way', () => {
    expect(canChangeAddress(order, null)).toEqual({ allowed: true });
  });

  it('allows when the courier is more than 1 km away', () => {
    expect(canChangeAddress(order, far).allowed).toBe(true);
  });

  it('blocks within 1 km and explains why', () => {
    const r = canChangeAddress(order, near);
    expect(r.allowed).toBe(false);
    expect(r.reason).toMatch(/less than 1 km/);
  });

  it('measures from the original address, so moving the pin cannot dodge the rule', () => {
    const moved = { ...order, address: { lat: home.lat + 0.05, lng: home.lng } };
    expect(canChangeAddress(moved, near).allowed).toBe(false);
  });

  it('refuses finished orders', () => {
    expect(canChangeAddress({ ...order, status: 'delivered' }, null).allowed).toBe(false);
  });
});

describe('canChat (FR-1.1 / 1.2)', () => {
  const allowed = (status: OrderStatus, thread: 'restaurant' | 'courier') => canChat({ status }, thread).allowed;

  it('customer ↔ restaurant until the food is ready', () => {
    expect(['placed', 'accepted', 'preparing'].every((s) => allowed(s as OrderStatus, 'restaurant'))).toBe(true);
    expect(['ready', 'picked_up', 'delivered', 'cancelled'].some((s) => allowed(s as OrderStatus, 'restaurant'))).toBe(false);
  });

  it('customer ↔ courier from pick-up until delivered', () => {
    expect(allowed('picked_up', 'courier') && allowed('arriving', 'courier')).toBe(true);
    expect(['placed', 'ready', 'delivered', 'cancelled'].some((s) => allowed(s as OrderStatus, 'courier'))).toBe(false);
    expect(canChat({ status: 'ready' }, 'courier').reason).toMatch(/picks up/);
  });
});

describe('branch change (FR-1.6)', () => {
  const now = new Date('2026-12-08T12:00:00Z');

  it('gives the customer exactly 3 minutes', () => {
    const c = proposeBranchChange('a', 'b', at(30), now);
    expect(c.status).toBe('pending');
    expect(c.expiresAt.getTime() - now.getTime()).toBe(ORDER_RULES.branchDecisionSeconds * 1000);
    expect(branchChangeState(c, new Date(now.getTime() + 179_000))).toBe('pending');
    expect(branchChangeState(c, new Date(now.getTime() + 180_000))).toBe('expired');
  });

  it('is "none" when nothing is pending', () => {
    expect(branchChangeState(null, now)).toBe('none');
    expect(branchChangeState({ status: 'accepted', expiresAt: now }, now)).toBe('none');
  });

  it('can only start before the food is ready, one at a time', () => {
    expect(canStartBranchChange({ status: 'preparing' }).allowed).toBe(true);
    expect(canStartBranchChange({ status: 'ready' }).allowed).toBe(false);
    expect(canStartBranchChange({ status: 'placed', branchChange: { status: 'pending' } }).allowed).toBe(false);
  });

  it('auto-cancel refunds in full to the original payment method', () => {
    expect(fullRefund(5250, 'No answer', now)).toEqual({
      amount: 5250,
      method: 'original',
      status: 'completed',
      reason: 'No answer',
      issuedAt: now,
    });
  });
});
