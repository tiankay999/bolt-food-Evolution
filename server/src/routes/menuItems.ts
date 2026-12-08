import { Router } from 'express';
import { isValidObjectId } from 'mongoose';

import { authUser, requireAuth } from '../middleware/auth';
import { MenuItemModel, RestaurantModel, UserModel } from '../models';
import { menuItemView } from '../services/catalog';
import {
  allergyConflicts,
  parseCustomizations,
  priceItem,
  type PriceableItem,
} from '../services/menuPricing';
import { notFound } from '../utils/httpError';
import { asObject, onlyKeys } from '../utils/validate';

export const menuItemsRouter = Router();
menuItemsRouter.use(requireAuth);

async function loadItem(id: string) {
  if (!isValidObjectId(id)) throw notFound('Menu item not found');
  const item = await MenuItemModel.findById(id);
  if (!item) throw notFound('Menu item not found');
  return item;
}

/** GET /menu-items/:id: item detail with allergy warnings and its restaurant. */
menuItemsRouter.get('/:id', async (req, res) => {
  const [item, user] = await Promise.all([loadItem(req.params.id), UserModel.findById(authUser(req).id)]);
  const restaurant = await RestaurantModel.findById(item.restaurantId);
  if (!restaurant) throw notFound('Restaurant not found');

  res.json({
    item: menuItemView(item, user?.allergies ?? []),
    restaurant: { id: restaurant.id as string, name: restaurant.name, cuisine: restaurant.cuisine, photo: restaurant.photo },
  });
});

/**
 * POST /menu-items/:id/price  { customizations: [{ action: 'remove'|'add', ingredient }] }
 * Live price for the customize screen (FR-5.2). Pricing happens on the server only.
 */
menuItemsRouter.post('/:id/price', async (req, res) => {
  const body = asObject(req.body ?? {});
  onlyKeys(body, ['customizations']);
  const customizations = parseCustomizations(body.customizations);

  const [item, user] = await Promise.all([loadItem(req.params.id), UserModel.findById(authUser(req).id)]);
  const price = priceItem(item.toObject() as unknown as PriceableItem, customizations);

  res.json({ ...price, allergyWarnings: allergyConflicts(price.allergens, user?.allergies ?? []) });
});
