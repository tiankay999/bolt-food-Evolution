import { Router } from 'express';
import { isValidObjectId } from 'mongoose';

import { authUser, requireAuth } from '../middleware/auth';
import { MenuItemModel, RestaurantModel, UserModel } from '../models';
import { deliveryPoint, menuItemView, restaurantSummary } from '../services/catalog';
import { notFound } from '../utils/httpError';

export const restaurantsRouter = Router();
restaurantsRouter.use(requireAuth);

/** GET /restaurants?lat&lng: list with nearest branch, fee and time, quickest first. */
restaurantsRouter.get('/', async (req, res) => {
  const user = await UserModel.findById(authUser(req).id);
  const to = deliveryPoint(req.query, user);
  const restaurants = await RestaurantModel.find();

  const list = restaurants
    .map((r) => restaurantSummary(r, to))
    .sort((a, b) => a.etaMinutes.min - b.etaMinutes.min);

  res.json({ restaurants: list, deliveryPoint: to });
});

/** GET /restaurants/:id?lat&lng: restaurant, branches and menu with allergy warnings. */
restaurantsRouter.get('/:id', async (req, res) => {
  if (!isValidObjectId(req.params.id)) throw notFound('Restaurant not found');
  const [restaurant, user] = await Promise.all([
    RestaurantModel.findById(req.params.id),
    UserModel.findById(authUser(req).id),
  ]);
  if (!restaurant) throw notFound('Restaurant not found');

  const to = deliveryPoint(req.query, user);
  const menu = await MenuItemModel.find({ restaurantId: restaurant._id, available: true }).sort({ category: 1, name: 1 });
  const allergies = user?.allergies ?? [];

  res.json({
    restaurant: {
      ...restaurantSummary(restaurant, to),
      branches: restaurant.branches.map((b) => b.toJSON()),
    },
    menu: menu.map((m) => menuItemView(m, allergies)),
  });
});
