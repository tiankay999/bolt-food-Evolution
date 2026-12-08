import { deliveryFeeFor, percentOf, pricing } from '../config/pricing';
import type { Allergen, DiscountType, LatLng, Pesewas } from '../types/domain';
import { badRequest } from '../utils/httpError';
import { estimateDelivery } from './eta';
import { distanceKm, nearest } from './geo';
import { priceItem, type CustomizationInput, type PriceableItem, type PricedCustomization } from './menuPricing';

/**
 * FR-6.1 – 6.3: the full order quote. Pure: no database, no clock.
 * The routes load the documents and pass them in; the same function prices the
 * "Review order" screen and the order that is actually created.
 */

export interface QuoteMenuItem extends PriceableItem {
  id: string;
  name: string;
  restaurantId: string;
}

export interface QuoteCartLine {
  menuItem: QuoteMenuItem;
  quantity: number;
  customizations: CustomizationInput[];
  specialInstructions?: string;
}

export interface QuoteBranch extends LatLng {
  id: string;
  name: string;
}

export interface QuoteCart {
  restaurant: { id: string; name: string; branches: QuoteBranch[]; prepHistoryMinutes: number[] };
  /** Optional: a specific branch. Defaults to the one nearest the address. */
  branchId?: string;
  lines: QuoteCartLine[];
}

export interface QuoteUser {
  isStudent: boolean;
  /** Orders already delivered. The order being quoted is number completedOrders + 1. */
  completedOrders: number;
  allergies: Allergen[];
}

export interface QuoteLine {
  menuItemId: string;
  name: string;
  quantity: number;
  basePrice: Pesewas;
  customizations: PricedCustomization[];
  unitPrice: Pesewas;
  lineTotal: Pesewas;
  allergens: Allergen[];
  specialInstructions: string;
}

export interface Discount {
  type: DiscountType;
  label: string;
  amount: Pesewas;
}

export interface Quote {
  restaurant: { id: string; name: string };
  branch: { id: string; name: string; distanceKm: number };
  lines: QuoteLine[];
  pricing: {
    foodTotal: Pesewas;
    /** What delivery would cost without the free-delivery waiver. */
    deliveryFeeBeforeWaiver: Pesewas;
    deliveryFee: Pesewas;
    serviceFee: Pesewas;
    vatAndLevies: Pesewas;
    discounts: Discount[];
    discountTotal: Pesewas;
    total: Pesewas;
  };
  freeDelivery: {
    threshold: Pesewas;
    qualified: boolean;
    /** FR-6.2: "Add GH¢20 more for free delivery". 0 once qualified. */
    amountToFreeDelivery: Pesewas;
  };
  /** Allergens in this order that the customer flagged (FR-5.3). */
  allergyWarnings: Allergen[];
  eta: { prepMinutes: number; minMinutes: number; maxMinutes: number };
}

export const MAX_LINES = 20;
export const MAX_QUANTITY = 20;

export function quote(cart: QuoteCart, user: QuoteUser, address: LatLng): Quote {
  if (!cart.lines.length) throw badRequest('Your cart is empty');
  if (cart.lines.length > MAX_LINES) throw badRequest(`At most ${MAX_LINES} different items per order`);

  // Branch: the requested one, or the nearest to the address.
  let branch: QuoteBranch;
  if (cart.branchId) {
    const found = cart.restaurant.branches.find((b) => b.id === cart.branchId);
    if (!found) throw badRequest('That branch does not belong to this restaurant');
    branch = found;
  } else {
    const near = nearest(address, cart.restaurant.branches);
    if (!near) throw badRequest('This restaurant has no branches');
    branch = near.item;
  }
  const km = distanceKm(branch, address);

  // Lines
  const lines: QuoteLine[] = cart.lines.map((line) => {
    if (line.menuItem.restaurantId !== cart.restaurant.id) {
      throw badRequest(`"${line.menuItem.name}" is from a different restaurant`);
    }
    if (!Number.isInteger(line.quantity) || line.quantity < 1 || line.quantity > MAX_QUANTITY) {
      throw badRequest(`Quantity for "${line.menuItem.name}" must be 1–${MAX_QUANTITY}`);
    }
    const price = priceItem(line.menuItem, line.customizations);
    return {
      menuItemId: line.menuItem.id,
      name: line.menuItem.name,
      quantity: line.quantity,
      basePrice: price.basePrice,
      customizations: price.customizations,
      unitPrice: price.unitPrice,
      lineTotal: price.unitPrice * line.quantity,
      allergens: price.allergens,
      specialInstructions: (line.specialInstructions ?? '').trim(),
    };
  });

  const foodTotal = lines.reduce((sum, l) => sum + l.lineTotal, 0);

  // Fees
  const threshold = pricing.delivery.freeDeliveryThreshold;
  const qualified = foodTotal >= threshold;
  const deliveryFeeBeforeWaiver = deliveryFeeFor(km);
  const deliveryFee = qualified ? 0 : deliveryFeeBeforeWaiver;

  const s = pricing.service;
  const serviceFee = Math.min(s.maxFee, Math.max(s.minFee, percentOf(foodTotal, s.rateBps)));
  const vatAndLevies = percentOf(deliveryFee + serviceFee, pricing.vatAndLevies.rateBps);

  // Discounts on the food total, applied automatically (FR-6.3). Never more than the food itself.
  const discounts: Discount[] = [];
  let remaining = foodTotal;
  const addDiscount = (type: DiscountType, label: string, amount: number) => {
    const applied = Math.min(remaining, amount);
    if (applied > 0) {
      discounts.push({ type, label, amount: applied });
      remaining -= applied;
    }
  };

  const st = pricing.discounts.student;
  if (user.isStudent) addDiscount('student', st.label, Math.min(st.maxAmount, percentOf(foodTotal, st.rateBps)));

  const loyalty = pricing.discounts.loyalty;
  const orderNumber = user.completedOrders + 1;
  if (orderNumber % loyalty.everyNthOrder === 0) addDiscount('loyalty', loyalty.label, loyalty.amount);

  const discountTotal = discounts.reduce((sum, d) => sum + d.amount, 0);
  const total = foodTotal + deliveryFee + serviceFee + vatAndLevies - discountTotal;

  // Allergy warnings across the whole order
  const flagged = new Set(user.allergies);
  const allergyWarnings = [...new Set(lines.flatMap((l) => l.allergens))].filter((a) => flagged.has(a));

  const eta = estimateDelivery(cart.restaurant.prepHistoryMinutes, km);

  return {
    restaurant: { id: cart.restaurant.id, name: cart.restaurant.name },
    branch: { id: branch.id, name: branch.name, distanceKm: Math.round(km * 10) / 10 },
    lines,
    pricing: {
      foodTotal,
      deliveryFeeBeforeWaiver,
      deliveryFee,
      serviceFee,
      vatAndLevies,
      discounts,
      discountTotal,
      total,
    },
    freeDelivery: { threshold, qualified, amountToFreeDelivery: Math.max(0, threshold - foodTotal) },
    allergyWarnings,
    eta: { prepMinutes: eta.prepMinutes, minMinutes: eta.minMinutes, maxMinutes: eta.maxMinutes },
  };
}
