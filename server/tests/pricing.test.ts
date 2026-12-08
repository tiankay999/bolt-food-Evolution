import { percentOf, pricing } from '../src/config/pricing';
import { quote, type QuoteCart, type QuoteMenuItem, type QuoteUser } from '../src/services/pricing';
import { HttpError } from '../src/utils/httpError';

const osu = { id: 'b-osu', name: 'Osu', lat: 5.5571, lng: -0.1818 };
const legon = { id: 'b-legon', name: 'East Legon', lat: 5.6357, lng: -0.1612 };

const kungPao: QuoteMenuItem = {
  id: 'm-kp',
  name: 'Kung Pao Chicken',
  restaurantId: 'r-wok',
  basePrice: 4500,
  ingredients: [
    { name: 'Chicken', included: true, required: true, removable: false, extraPrice: 0, allergens: [] },
    { name: 'Roasted peanuts', included: true, required: false, removable: true, extraPrice: 500, allergens: ['peanuts'] },
    { name: 'Extra chicken', included: false, required: false, removable: true, extraPrice: 1200, allergens: [] },
  ],
};

/** A plain item at any price, for threshold tests. */
const plain = (price: number): QuoteMenuItem => ({
  id: `m-${price}`,
  name: `Item ${price}`,
  restaurantId: 'r-wok',
  basePrice: price,
  ingredients: [],
});

const cartOf = (lines: QuoteCart['lines'], branchId?: string): QuoteCart => ({
  restaurant: { id: 'r-wok', name: 'Golden Wok', branches: [osu, legon], prepHistoryMinutes: [20, 20] },
  branchId,
  lines,
});

const regular: QuoteUser = { isStudent: false, completedOrders: 0, allergies: [] };
const student: QuoteUser = { isStudent: true, completedOrders: 4, allergies: ['peanuts'] };
/** Delivering right next to the Osu branch: distance ≈ 0 → minimum delivery fee. */
const atOsu = { lat: osu.lat, lng: osu.lng };

function expect400(fn: () => unknown, message: RegExp) {
  try {
    fn();
    throw new Error('expected an error');
  } catch (err) {
    expect(err).toBeInstanceOf(HttpError);
    expect((err as HttpError).status).toBe(400);
    expect((err as HttpError).message).toMatch(message);
  }
}

describe('quote(): the Review order example', () => {
  // 2 × Kung Pao without peanuts = 2 × GH¢40, student, peanut allergy.
  const q = quote(
    cartOf([{ menuItem: kungPao, quantity: 2, customizations: [{ action: 'remove', ingredient: 'Roasted peanuts' }] }]),
    student,
    atOsu,
  );

  it('prices the lines from the server-side item price', () => {
    expect(q.lines[0]).toEqual(
      expect.objectContaining({ unitPrice: 4000, lineTotal: 8000, quantity: 2, allergens: [] }),
    );
  });

  it('itemizes every fee (FR-6.1)', () => {
    expect(q.pricing).toEqual({
      foodTotal: 8000,
      deliveryFeeBeforeWaiver: 800, // minimum fee at ~0 km
      deliveryFee: 800,
      serviceFee: 400, // 5% of 8000
      vatAndLevies: 240, // 20% of (800 + 400)
      discounts: [{ type: 'student', label: pricing.discounts.student.label, amount: 800 }], // 10% of 8000
      discountTotal: 800,
      total: 8000 + 800 + 400 + 240 - 800,
    });
  });

  it('shows how much more is needed for free delivery (FR-6.2): "Add GH¢20 more"', () => {
    expect(q.freeDelivery).toEqual({ threshold: 10000, qualified: false, amountToFreeDelivery: 2000 });
  });

  it('has no allergy warning once peanuts are removed', () => {
    expect(q.allergyWarnings).toEqual([]);
  });

  it('total equals the sum of its parts and is integer pesewas', () => {
    const p = q.pricing;
    expect(p.total).toBe(p.foodTotal + p.deliveryFee + p.serviceFee + p.vatAndLevies - p.discountTotal);
    for (const v of [p.foodTotal, p.deliveryFee, p.serviceFee, p.vatAndLevies, p.total]) {
      expect(Number.isInteger(v)).toBe(true);
    }
  });
});

describe('quote(): free delivery', () => {
  it('waives delivery at the threshold and charges VAT on the service fee only', () => {
    const q = quote(cartOf([{ menuItem: plain(10000), quantity: 1, customizations: [] }]), regular, atOsu);
    expect(q.freeDelivery).toEqual({ threshold: 10000, qualified: true, amountToFreeDelivery: 0 });
    expect(q.pricing.deliveryFeeBeforeWaiver).toBe(800);
    expect(q.pricing.deliveryFee).toBe(0);
    expect(q.pricing.vatAndLevies).toBe(percentOf(q.pricing.serviceFee, pricing.vatAndLevies.rateBps));
  });

  it('uses the food total before discounts for the threshold', () => {
    const q = quote(cartOf([{ menuItem: plain(10000), quantity: 1, customizations: [] }]), { ...regular, isStudent: true }, atOsu);
    expect(q.freeDelivery.qualified).toBe(true);
  });
});

describe('quote(): service fee limits', () => {
  it('charges at least the minimum', () => {
    const q = quote(cartOf([{ menuItem: plain(1000), quantity: 1, customizations: [] }]), regular, atOsu);
    expect(q.pricing.serviceFee).toBe(pricing.service.minFee);
  });

  it('never charges more than the maximum', () => {
    const q = quote(cartOf([{ menuItem: plain(20000), quantity: 2, customizations: [] }]), regular, atOsu);
    expect(q.pricing.serviceFee).toBe(pricing.service.maxFee);
  });
});

describe('quote(): discounts (FR-6.3)', () => {
  it('gives no discount to a regular customer on a normal order', () => {
    const q = quote(cartOf([{ menuItem: kungPao, quantity: 1, customizations: [] }]), regular, atOsu);
    expect(q.pricing.discounts).toEqual([]);
    expect(q.pricing.discountTotal).toBe(0);
  });

  it('caps the student discount', () => {
    const q = quote(cartOf([{ menuItem: plain(20000), quantity: 1, customizations: [] }]), { ...regular, isStudent: true }, atOsu);
    expect(q.pricing.discounts[0]).toEqual(expect.objectContaining({ type: 'student', amount: pricing.discounts.student.maxAmount }));
  });

  it.each([
    [2, true], // 3rd order
    [5, true], // 6th order
    [0, false],
    [3, false],
  ])('loyalty reward with %i completed orders → %s', (completedOrders, applies) => {
    const q = quote(cartOf([{ menuItem: kungPao, quantity: 1, customizations: [] }]), { ...regular, completedOrders }, atOsu);
    const loyalty = q.pricing.discounts.find((d) => d.type === 'loyalty');
    expect(Boolean(loyalty)).toBe(applies);
    if (loyalty) expect(loyalty.amount).toBe(pricing.discounts.loyalty.amount);
  });

  it('stacks student and loyalty, but never discounts more than the food', () => {
    const q = quote(
      cartOf([{ menuItem: plain(500), quantity: 1, customizations: [] }]),
      { isStudent: true, completedOrders: 2, allergies: [] },
      atOsu,
    );
    expect(q.pricing.discounts.map((d) => [d.type, d.amount])).toEqual([
      ['student', 50],
      ['loyalty', 450], // only what is left of the GH¢5 food
    ]);
    expect(q.pricing.discountTotal).toBe(q.pricing.foodTotal);
  });
});

describe('quote(): branch and delivery fee', () => {
  it('picks the nearest branch when none is given', () => {
    const q = quote(cartOf([{ menuItem: kungPao, quantity: 1, customizations: [] }]), regular, { lat: 5.6492, lng: -0.1874 });
    expect(q.branch.name).toBe('East Legon');
  });

  it('honours a requested branch and charges by its distance', () => {
    const near = quote(cartOf([{ menuItem: kungPao, quantity: 1, customizations: [] }], 'b-osu'), regular, atOsu);
    const far = quote(cartOf([{ menuItem: kungPao, quantity: 1, customizations: [] }], 'b-legon'), regular, atOsu);
    expect(far.pricing.deliveryFee).toBeGreaterThan(near.pricing.deliveryFee);
    expect(far.eta.minMinutes).toBeGreaterThan(near.eta.minMinutes);
  });

  it('rejects a branch from another restaurant', () => {
    expect400(() => quote(cartOf([{ menuItem: kungPao, quantity: 1, customizations: [] }], 'b-nope'), regular, atOsu), /branch/);
  });
});

describe('quote(): warnings and validation', () => {
  it('warns about flagged allergens left in the order', () => {
    const q = quote(cartOf([{ menuItem: kungPao, quantity: 1, customizations: [] }]), student, atOsu);
    expect(q.allergyWarnings).toEqual(['peanuts']);
  });

  it('rejects an empty cart', () => {
    expect400(() => quote(cartOf([]), regular, atOsu), /empty/);
  });

  it.each([0, 21, 1.5])('rejects quantity %p', (quantity) => {
    expect400(() => quote(cartOf([{ menuItem: kungPao, quantity, customizations: [] }]), regular, atOsu), /Quantity/);
  });

  it('rejects items from another restaurant', () => {
    const other = { ...kungPao, restaurantId: 'r-other' };
    expect400(() => quote(cartOf([{ menuItem: other, quantity: 1, customizations: [] }]), regular, atOsu), /different restaurant/);
  });

  it('rejects too many lines', () => {
    const lines = Array.from({ length: 21 }, (_, i) => ({ menuItem: plain(100 + i), quantity: 1, customizations: [] }));
    expect400(() => quote(cartOf(lines), regular, atOsu), /At most/);
  });

  it('trims special instructions', () => {
    const q = quote(cartOf([{ menuItem: kungPao, quantity: 1, customizations: [], specialInstructions: '  extra spicy  ' }]), regular, atOsu);
    expect(q.lines[0].specialInstructions).toBe('extra spicy');
  });
});
