import type { Allergen, Pesewas } from '../types/domain';
import { badRequest } from '../utils/httpError';

/**
 * FR-5.1 / 5.2: price one menu item with the customer's ingredient changes.
 * This is the only place item prices are calculated; the app displays the result.
 */

export interface PricedIngredient {
  name: string;
  included: boolean;
  required: boolean;
  removable: boolean;
  extraPrice: Pesewas;
  allergens: Allergen[];
}

export interface PriceableItem {
  basePrice: Pesewas;
  ingredients: PricedIngredient[];
}

export interface CustomizationInput {
  action: 'remove' | 'add';
  ingredient: string;
}

export interface PricedCustomization extends CustomizationInput {
  /** Negative for a removal credit, positive for an extra. */
  priceDelta: Pesewas;
}

export interface ItemPrice {
  basePrice: Pesewas;
  customizations: PricedCustomization[];
  unitPrice: Pesewas;
  /** Allergens still in the item after the changes. */
  allergens: Allergen[];
}

/** Allergens in the ingredients that are currently in the item. */
export function allergensOf(ingredients: PricedIngredient[], present: (i: PricedIngredient) => boolean = (i) => i.included) {
  const set = new Set<Allergen>();
  for (const ing of ingredients) if (present(ing)) ing.allergens.forEach((a) => set.add(a));
  return [...set];
}

/** Validates raw request input. Throws 400 with a readable message on anything invalid. */
export function parseCustomizations(raw: unknown): CustomizationInput[] {
  if (raw === undefined || raw === null) return [];
  if (!Array.isArray(raw)) throw badRequest('customizations must be an array');
  if (raw.length > 30) throw badRequest('Too many customizations');
  return raw.map((c, i) => {
    if (typeof c !== 'object' || c === null) throw badRequest(`customizations[${i}] must be an object`);
    const { action, ingredient } = c as Record<string, unknown>;
    if (action !== 'remove' && action !== 'add') {
      throw badRequest(`customizations[${i}].action must be "remove" or "add"`);
    }
    if (typeof ingredient !== 'string' || !ingredient.trim()) {
      throw badRequest(`customizations[${i}].ingredient is required`);
    }
    return { action, ingredient: ingredient.trim() };
  });
}

export function priceItem(item: PriceableItem, customizations: CustomizationInput[]): ItemPrice {
  const byName = new Map(item.ingredients.map((i) => [i.name.toLowerCase(), i]));
  const seen = new Set<string>();
  const priced: PricedCustomization[] = [];

  for (const c of customizations) {
    const key = c.ingredient.toLowerCase();
    const ing = byName.get(key);
    if (!ing) throw badRequest(`"${c.ingredient}" is not an ingredient of this item`);
    if (seen.has(key)) throw badRequest(`"${ing.name}" is changed more than once`);
    seen.add(key);

    if (c.action === 'remove') {
      if (!ing.included) throw badRequest(`"${ing.name}" is not in this item, so it can't be removed`);
      if (ing.required || !ing.removable) throw badRequest(`"${ing.name}" is required and can't be removed`);
      priced.push({ action: 'remove', ingredient: ing.name, priceDelta: -ing.extraPrice });
    } else {
      if (ing.included) throw badRequest(`"${ing.name}" is already included`);
      priced.push({ action: 'add', ingredient: ing.name, priceDelta: ing.extraPrice });
    }
  }

  const removed = new Set(priced.filter((p) => p.action === 'remove').map((p) => p.ingredient));
  const added = new Set(priced.filter((p) => p.action === 'add').map((p) => p.ingredient));
  const present = (i: PricedIngredient) => (i.included && !removed.has(i.name)) || added.has(i.name);

  const unitPrice = Math.max(0, item.basePrice + priced.reduce((sum, p) => sum + p.priceDelta, 0));

  return {
    basePrice: item.basePrice,
    customizations: priced,
    unitPrice,
    allergens: allergensOf(item.ingredients, present),
  };
}

/** Allergens in `allergens` that the customer flagged (FR-5.3). */
export function allergyConflicts(allergens: Allergen[], userAllergies: Allergen[]): Allergen[] {
  const flagged = new Set(userAllergies);
  return allergens.filter((a) => flagged.has(a));
}
