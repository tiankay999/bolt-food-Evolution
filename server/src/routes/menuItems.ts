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

const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * GET /menu-items?q=&cuisine=&limit=: dishes across all restaurants, for Home and Search.
 * `q` matches the dish name, description or category; `cuisine` matches the restaurant's cuisine.
 * With neither, returns the best-rated dishes.
 */
menuItemsRouter.get('/', async (req, res) => {
  const q = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 60) : '';
  const cuisine = typeof req.query.cuisine === 'string' ? req.query.cuisine.trim().slice(0, 40) : '';
  const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 20));

  const filter: Record<string, unknown> = { available: true };
  if (q) {
    const re = new RegExp(escapeRegex(q), 'i');
    filter.$or = [{ name: re }, { description: re }, { category: re }];
  }
  if (cuisine) {
    const ids = await RestaurantModel.find({ cuisine: new RegExp(`^${escapeRegex(cuisine)}$`, 'i') }).distinct('_id');
    filter.restaurantId = { $in: ids };
  }

  const [items, user] = await Promise.all([
    MenuItemModel.find(filter).sort({ rating: -1, ratingCount: -1, name: 1 }).limit(limit),
    UserModel.findById(authUser(req).id),
  ]);
  const restaurants = await RestaurantModel.find({ _id: { $in: items.map((i) => i.restaurantId) } });
  const byId = new Map(restaurants.map((r) => [String(r._id), r]));
  const allergies = user?.allergies ?? [];

  res.json({
    items: items.flatMap((m) => {
      const r = byId.get(String(m.restaurantId));
      if (!r) return [];
      return [{ ...menuItemView(m, allergies), restaurant: { id: r.id as string, name: r.name, cuisine: r.cuisine, photo: r.photo } }];
    }),
  });
});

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
