import {
  allergensOf,
  allergyConflicts,
  parseCustomizations,
  priceItem,
  type PriceableItem,
} from '../src/services/menuPricing';
import { HttpError } from '../src/utils/httpError';

/** Mirrors the seeded Kung Pao Chicken. */
const kungPao: PriceableItem = {
  basePrice: 4500,
  ingredients: [
    { name: 'Chicken', included: true, required: true, removable: false, extraPrice: 0, allergens: [] },
    { name: 'Roasted peanuts', included: true, required: false, removable: true, extraPrice: 500, allergens: ['peanuts'] },
    { name: 'Soy glaze', included: true, required: false, removable: true, extraPrice: 0, allergens: ['soy'] },
    { name: 'Extra chicken', included: false, required: false, removable: true, extraPrice: 1200, allergens: [] },
    { name: 'Cashew nuts', included: false, required: false, removable: true, extraPrice: 700, allergens: ['tree_nuts'] },
  ],
};

const expect400 = (fn: () => unknown, message: RegExp) => {
  try {
    fn();
    throw new Error('expected an error');
  } catch (err) {
    expect(err).toBeInstanceOf(HttpError);
    expect((err as HttpError).status).toBe(400);
    expect((err as HttpError).message).toMatch(message);
  }
};

describe('priceItem', () => {
  it('returns the base price with no changes', () => {
    const p = priceItem(kungPao, []);
    expect(p.unitPrice).toBe(4500);
    expect(p.customizations).toEqual([]);
    expect(p.allergens.sort()).toEqual(['peanuts', 'soy']);
  });

  it('Figma fix #1: removing peanuts takes GH¢5 off (GH¢45 → GH¢40) and drops the allergen', () => {
    const p = priceItem(kungPao, [{ action: 'remove', ingredient: 'Roasted peanuts' }]);
    expect(p.customizations).toEqual([{ action: 'remove', ingredient: 'Roasted peanuts', priceDelta: -500 }]);
    expect(p.unitPrice).toBe(4000);
    expect(p.allergens).toEqual(['soy']);
  });

  it('adds the price of extras and their allergens', () => {
    const p = priceItem(kungPao, [
      { action: 'add', ingredient: 'Extra chicken' },
      { action: 'add', ingredient: 'cashew nuts' }, // case-insensitive
    ]);
    expect(p.unitPrice).toBe(4500 + 1200 + 700);
    expect(p.customizations[1]).toEqual({ action: 'add', ingredient: 'Cashew nuts', priceDelta: 700 });
    expect(p.allergens).toContain('tree_nuts');
  });

  it('combines removals and extras', () => {
    const p = priceItem(kungPao, [
      { action: 'remove', ingredient: 'Roasted peanuts' },
      { action: 'add', ingredient: 'Extra chicken' },
    ]);
    expect(p.unitPrice).toBe(4500 - 500 + 1200);
  });

  it('removing a free ingredient does not change the price', () => {
    expect(priceItem(kungPao, [{ action: 'remove', ingredient: 'Soy glaze' }]).unitPrice).toBe(4500);
  });

  it('never goes below zero', () => {
    const cheap: PriceableItem = {
      basePrice: 300,
      ingredients: [{ name: 'Big thing', included: true, required: false, removable: true, extraPrice: 500, allergens: [] }],
    };
    expect(priceItem(cheap, [{ action: 'remove', ingredient: 'Big thing' }]).unitPrice).toBe(0);
  });

  it('rejects removing a required ingredient', () => {
    expect400(() => priceItem(kungPao, [{ action: 'remove', ingredient: 'Chicken' }]), /required/);
  });

  it('rejects removing an extra that is not in the item', () => {
    expect400(() => priceItem(kungPao, [{ action: 'remove', ingredient: 'Extra chicken' }]), /not in this item/);
  });

  it('rejects adding something already included', () => {
    expect400(() => priceItem(kungPao, [{ action: 'add', ingredient: 'Roasted peanuts' }]), /already included/);
  });

  it('rejects unknown ingredients', () => {
    expect400(() => priceItem(kungPao, [{ action: 'add', ingredient: 'Gold leaf' }]), /not an ingredient/);
  });

  it('rejects changing the same ingredient twice', () => {
    expect400(
      () =>
        priceItem(kungPao, [
          { action: 'remove', ingredient: 'Roasted peanuts' },
          { action: 'remove', ingredient: 'roasted peanuts' },
        ]),
      /more than once/,
    );
  });
});

describe('parseCustomizations', () => {
  it('accepts missing input as no changes', () => {
    expect(parseCustomizations(undefined)).toEqual([]);
  });

  it('trims ingredient names', () => {
    expect(parseCustomizations([{ action: 'remove', ingredient: '  Roasted peanuts ' }])).toEqual([
      { action: 'remove', ingredient: 'Roasted peanuts' },
    ]);
  });

  it.each([
    ['not an array', 'nope', /must be an array/],
    ['bad action', [{ action: 'substitute', ingredient: 'x' }], /action/],
    ['missing ingredient', [{ action: 'add' }], /ingredient is required/],
    ['non-object entry', [42], /must be an object/],
    ['too many', Array.from({ length: 31 }, () => ({ action: 'add', ingredient: 'x' })), /Too many/],
  ])('rejects %s', (_label, input, message) => {
    expect400(() => parseCustomizations(input), message);
  });
});

describe('allergens', () => {
  it('lists allergens of included ingredients only', () => {
    expect(allergensOf(kungPao.ingredients).sort()).toEqual(['peanuts', 'soy']);
  });

  it('finds conflicts with the customer profile', () => {
    expect(allergyConflicts(['peanuts', 'soy'], ['peanuts', 'dairy'])).toEqual(['peanuts']);
    expect(allergyConflicts(['soy'], [])).toEqual([]);
  });
});
