import { isValidObjectId } from 'mongoose';

import { MenuItemModel, RestaurantModel, type UserDoc } from '../models';
import { PAYMENT_TYPES, type PaymentType, type SavedAddress } from '../types/domain';
import { badRequest } from '../utils/httpError';
import { asObject, onlyKeys, optionalString, parseAddress } from '../utils/validate';
import { parseCustomizations, type CustomizationInput, type PriceableItem } from './menuPricing';
import { MAX_LINES, quote, type Quote, type QuoteCart } from './pricing';

/** What the app sends for a quote or an order. */
export interface OrderRequest {
  restaurantId: string;
  branchId?: string;
  address: SavedAddress;
  items: { menuItemId: string; quantity: number; customizations: CustomizationInput[]; specialInstructions: string }[];
  specialInstructions: string;
  paymentType?: PaymentType;
  /** The total the customer saw. If the server's total differs, the order is refused (409). */
  expectedTotal?: number;
}

/** Display label for the mocked payment methods. No card or wallet data is stored. */
export const PAYMENT_LABELS: Record<PaymentType, string> = {
  momo: 'MTN MoMo •••• 0291',
  card: 'Card •••• 0291',
};

export function parseOrderRequest(raw: unknown, { forOrder }: { forOrder: boolean }): OrderRequest {
  const body = asObject(raw);
  onlyKeys(body, ['restaurantId', 'branchId', 'address', 'items', 'specialInstructions', 'paymentType', 'expectedTotal']);

  const restaurantId = body.restaurantId;
  if (typeof restaurantId !== 'string' || !isValidObjectId(restaurantId)) throw badRequest('restaurantId is invalid');

  const branchId = body.branchId;
  if (branchId !== undefined && (typeof branchId !== 'string' || !isValidObjectId(branchId))) {
    throw badRequest('branchId is invalid');
  }

  if (!Array.isArray(body.items) || body.items.length === 0) throw badRequest('Your cart is empty');
  if (body.items.length > MAX_LINES) throw badRequest(`At most ${MAX_LINES} different items per order`);
  const items = body.items.map((rawItem, i) => {
    const it = asObject(rawItem);
    onlyKeys(it, ['menuItemId', 'quantity', 'customizations', 'specialInstructions']);
    if (typeof it.menuItemId !== 'string' || !isValidObjectId(it.menuItemId)) {
      throw badRequest(`items[${i}].menuItemId is invalid`);
    }
    if (typeof it.quantity !== 'number') throw badRequest(`items[${i}].quantity must be a number`);
    return {
      menuItemId: it.menuItemId,
      quantity: it.quantity,
      customizations: parseCustomizations(it.customizations),
      specialInstructions: optionalString(it, 'specialInstructions', { max: 300 }) ?? '',
    };
  });

  let paymentType: PaymentType | undefined;
  let expectedTotal: number | undefined;
  if (forOrder) {
    if (!PAYMENT_TYPES.includes(body.paymentType as PaymentType)) {
      throw badRequest(`paymentType must be one of: ${PAYMENT_TYPES.join(', ')}`);
    }
    paymentType = body.paymentType as PaymentType;
    if (body.expectedTotal !== undefined) {
      if (!Number.isInteger(body.expectedTotal)) throw badRequest('expectedTotal must be integer pesewas');
      expectedTotal = body.expectedTotal as number;
    }
  }

  return {
    restaurantId,
    branchId: branchId as string | undefined,
    address: parseAddress(body.address),
    items,
    specialInstructions: optionalString(body, 'specialInstructions', { max: 300 }) ?? '',
    paymentType,
    expectedTotal,
  };
}

/** Loads the restaurant and menu items, then prices everything with quote(). */
export async function quoteRequest(req: OrderRequest, user: UserDoc): Promise<Quote> {
  const restaurant = await RestaurantModel.findById(req.restaurantId);
  if (!restaurant) throw badRequest('Restaurant not found');

  const ids = [...new Set(req.items.map((i) => i.menuItemId))];
  const menuItems = await MenuItemModel.find({ _id: { $in: ids } });
  const byId = new Map(menuItems.map((m) => [String(m._id), m]));

  const cart: QuoteCart = {
    restaurant: {
      id: String(restaurant._id),
      name: restaurant.name,
      prepHistoryMinutes: restaurant.prepHistoryMinutes,
      branches: restaurant.branches.map((b) => ({ id: String(b._id), name: b.name, lat: b.lat, lng: b.lng })),
    },
    branchId: req.branchId,
    lines: req.items.map((line) => {
      const m = byId.get(line.menuItemId);
      if (!m) throw badRequest('One of the items no longer exists. Please review your cart.');
      if (!m.available) throw badRequest(`"${m.name}" is not available right now`);
      return {
        menuItem: {
          ...(m.toObject() as unknown as PriceableItem),
          id: String(m._id),
          name: m.name,
          restaurantId: String(m.restaurantId),
        },
        quantity: line.quantity,
        customizations: line.customizations,
        specialInstructions: line.specialInstructions,
      };
    }),
  };

  return quote(
    cart,
    { isStudent: user.isStudent, completedOrders: user.completedOrders, allergies: user.allergies },
    req.address,
  );
}
