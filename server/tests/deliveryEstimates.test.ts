import { deliveryFeeFor, pricing } from '../src/config/pricing';
import { estimateDelivery, ETA_RULES, predictPrepMinutes, travelMinutes } from '../src/services/eta';
import { distanceKm, nearest } from '../src/services/geo';

describe('deliveryFeeFor', () => {
  it('never goes below the minimum fee', () => {
    expect(deliveryFeeFor(0)).toBe(pricing.delivery.minFee);
  });

  it('grows with distance and rounds up to 50 pesewas', () => {
    // 700 + 200 × 3.1 = 1320 → 1350
    expect(deliveryFeeFor(3.1)).toBe(1350);
  });

  it('is capped at the maximum fee', () => {
    expect(deliveryFeeFor(500)).toBe(pricing.delivery.maxFee);
  });

  it('always returns integer pesewas', () => {
    for (const km of [0.33, 1.7, 4.21, 9.99]) expect(Number.isInteger(deliveryFeeFor(km))).toBe(true);
  });
});

describe('predictPrepMinutes (FR-2.1)', () => {
  it('averages only the last N orders', () => {
    const old = Array(20).fill(60);
    const recent = Array(ETA_RULES.prepSampleSize).fill(12);
    expect(predictPrepMinutes([...old, ...recent])).toBe(12);
  });

  it('falls back to the default without history', () => {
    expect(predictPrepMinutes([])).toBe(ETA_RULES.defaultPrepMinutes);
  });
});

describe('estimateDelivery', () => {
  it('adds prep, travel and handover, with a 10-minute range', () => {
    const e = estimateDelivery([10, 20], 5);
    expect(e.prepMinutes).toBe(15);
    expect(e.minMinutes).toBe(15 + travelMinutes(5) + ETA_RULES.handoverMinutes);
    expect(e.maxMinutes - e.minMinutes).toBe(ETA_RULES.rangeMinutes);
  });
});

describe('geo', () => {
  it('measures Legon → Osu at roughly 11 km', () => {
    const km = distanceKm({ lat: 5.6502, lng: -0.1869 }, { lat: 5.5571, lng: -0.1818 });
    expect(km).toBeGreaterThan(10);
    expect(km).toBeLessThan(11);
  });

  it('picks the nearest branch', () => {
    const branches = [
      { name: 'Osu', lat: 5.5571, lng: -0.1818 },
      { name: 'East Legon', lat: 5.6357, lng: -0.1612 },
    ];
    expect(nearest({ lat: 5.6492, lng: -0.1874 }, branches)?.item.name).toBe('East Legon');
    expect(nearest({ lat: 0, lng: 0 }, [])).toBeNull();
  });
});
