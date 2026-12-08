import { chooseCourier, deliveryEta, DISPATCH_RULES, planDispatch, predictPrepMinutes } from '../src/services/dispatch';
import { travelMinutes } from '../src/services/eta';

const placedAt = new Date('2026-12-08T12:00:00Z');
const min = 60_000;
const after = (d: Date) => (d.getTime() - placedAt.getTime()) / min;

describe('predictPrepMinutes (FR-2.1)', () => {
  it('averages the restaurant prep history', () => {
    expect(predictPrepMinutes([10, 20, 30])).toBe(20);
  });
  it('uses only the most recent 10 orders', () => {
    expect(predictPrepMinutes([100, 100, ...Array(10).fill(12)])).toBe(12);
  });
  it('falls back to a default without history', () => {
    expect(predictPrepMinutes([])).toBe(15);
  });
});

describe('planDispatch (FR-2.2)', () => {
  it('sends the courier so they arrive when the food is ready, not before', () => {
    const plan = planDispatch({ placedAt, prepMinutes: 20, travelToBranchMinutes: 8 });
    expect(after(plan.readyAt)).toBe(20);
    expect(after(plan.dispatchAt)).toBe(12);
    expect(after(plan.courierArrivesAt)).toBe(20);
    expect(plan.withinTarget).toBe(true);
  });

  it('never dispatches before the order was placed', () => {
    const plan = planDispatch({ placedAt, prepMinutes: 10, travelToBranchMinutes: 14 });
    expect(plan.dispatchAt).toEqual(placedAt);
    expect(after(plan.courierArrivesAt)).toBe(14); // 4 min after ready: still ≤ 5
    expect(plan.withinTarget).toBe(true);
  });

  it('flags when even an immediate dispatch arrives more than 5 min after ready', () => {
    const plan = planDispatch({ placedAt, prepMinutes: 10, travelToBranchMinutes: 16 });
    expect(after(plan.courierArrivesAt) - after(plan.readyAt)).toBeGreaterThan(DISPATCH_RULES.maxArrivalAfterReadyMinutes);
    expect(plan.withinTarget).toBe(false);
  });

  it('arrival is always ≤ ready + 5 min when the courier can make it', () => {
    for (let prep = 5; prep <= 40; prep += 5) {
      for (let travel = 1; travel <= prep + 5; travel += 2) {
        const p = planDispatch({ placedAt, prepMinutes: prep, travelToBranchMinutes: travel });
        expect(p.courierArrivesAt.getTime()).toBeLessThanOrEqual(p.readyAt.getTime() + 5 * min);
        expect(p.dispatchAt.getTime()).toBeGreaterThanOrEqual(placedAt.getTime());
      }
    }
  });

  it('scales with the simulated minute length', () => {
    const plan = planDispatch({ placedAt, prepMinutes: 20, travelToBranchMinutes: 8 }, 6_000);
    expect(plan.readyAt.getTime() - placedAt.getTime()).toBe(120_000);
  });
});

describe('chooseCourier', () => {
  const branch = { lat: 5.6, lng: -0.18 };
  const couriers = [
    { id: 'far', location: { lat: 5.7, lng: -0.18 }, available: true },
    { id: 'near-busy', location: { lat: 5.601, lng: -0.18 }, available: false },
    { id: 'near', location: { lat: 5.61, lng: -0.18 }, available: true },
  ];

  it('picks the nearest free courier with their travel time', () => {
    const pick = chooseCourier(couriers, branch)!;
    expect(pick.courier.id).toBe('near');
    expect(pick.minutes).toBe(travelMinutes(pick.km));
  });

  it('returns null when nobody is free', () => {
    expect(chooseCourier(couriers.map((c) => ({ ...c, available: false })), branch)).toBeNull();
  });
});

describe('deliveryEta', () => {
  it('leaves when both the food and the courier are there, then rides and hands over', () => {
    const readyAt = new Date(placedAt.getTime() + 20 * min);
    const late = new Date(placedAt.getTime() + 24 * min);
    const eta = deliveryEta({ readyAt, courierAtBranchAt: late, branchToCustomerKm: 3 });
    expect(after(eta)).toBe(24 + travelMinutes(3) + 3);
  });
});
