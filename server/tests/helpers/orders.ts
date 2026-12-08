import request from 'supertest';
import type { Express } from 'express';

import { MenuItemModel, RestaurantModel } from '../../src/models';

export const address = { label: 'Legon Hall, Annex B', lat: 5.6492, lng: -0.1874, landmark: 'Main gate' };
export const as = (token: string) => ({ Authorization: `Bearer ${token}` });

export async function login(app: Express, email: string) {
  const res = await request(app).post('/auth/login').send({ email, password: 'demo1234' });
  if (!res.body.token) throw new Error(`login failed for ${email}`);
  return res.body.token as string;
}

/** Places a Golden Wok order (quote → place) and returns { order, pin }. */
export async function placeOrder(app: Express, token: string) {
  const restaurant = await RestaurantModel.findOne({ name: 'Golden Wok' });
  const item = await MenuItemModel.findOne({ name: 'Kung Pao Chicken' });
  const cart = {
    restaurantId: String(restaurant!._id),
    address,
    items: [{ menuItemId: String(item!._id), quantity: 1 }],
  };
  const quote = (await request(app).post('/orders/quote').set(as(token)).send(cart)).body.quote;
  const res = await request(app)
    .post('/orders')
    .set(as(token))
    .send({ ...cart, paymentType: 'momo', expectedTotal: quote.pricing.total })
    .expect(201);
  return res.body as { order: { id: string; [k: string]: unknown }; pin: string };
}
