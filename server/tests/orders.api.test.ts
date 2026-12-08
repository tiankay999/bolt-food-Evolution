import bcrypt from 'bcryptjs';
import request from 'supertest';

import { createApp } from '../src/app';
import { MenuItemModel, OrderModel, RestaurantModel } from '../src/models';
import { seedDatabase } from '../src/seed/seed';
import { connectTestDb, disconnectTestDb } from './helpers/db';

const app = createApp();
let customer: string;
let courier: string;
let restaurantId: string;
let kungPaoId: string;

const address = { label: 'Legon Hall, Annex B', lat: 5.6492, lng: -0.1874, landmark: 'Call me at the main gate' };

async function login(email: string) {
  const res = await request(app).post('/auth/login').send({ email, password: 'demo1234' });
  return res.body.token as string;
}

beforeAll(async () => {
  await connectTestDb('orders-test');
  await seedDatabase();
  customer = await login('customer@demo.com');
  courier = await login('courier@demo.com');
  restaurantId = String((await RestaurantModel.findOne({ name: 'Golden Wok' }))!._id);
  kungPaoId = String((await MenuItemModel.findOne({ name: 'Kung Pao Chicken' }))!._id);
});

afterAll(disconnectTestDb);

const as = (token: string) => ({ Authorization: `Bearer ${token}` });
const cart = (extra: Record<string, unknown> = {}) => ({
  restaurantId,
  address,
  items: [
    {
      menuItemId: kungPaoId,
      quantity: 2,
      customizations: [{ action: 'remove', ingredient: 'Roasted peanuts' }],
      specialInstructions: 'No chilli please',
    },
  ],
  ...extra,
});

describe('POST /orders/quote', () => {
  it('returns the full breakdown for the student customer', async () => {
    const res = await request(app).post('/orders/quote').set(as(customer)).send(cart()).expect(200);
    const { quote } = res.body;
    expect(quote.lines[0]).toEqual(expect.objectContaining({ unitPrice: 4000, lineTotal: 8000 }));
    expect(quote.pricing.foodTotal).toBe(8000);
    expect(quote.pricing.discounts.map((d: { type: string }) => d.type)).toEqual(['student']);
    expect(quote.freeDelivery.amountToFreeDelivery).toBe(2000);
    expect(quote.branch.name).toMatch(/East Legon/); // nearest Golden Wok branch to Legon
  });

  it('is customer-only', async () => {
    await request(app).post('/orders/quote').set(as(courier)).send(cart()).expect(403);
    await request(app).post('/orders/quote').send(cart()).expect(401);
  });

  it('rejects bad input', async () => {
    await request(app).post('/orders/quote').set(as(customer)).send(cart({ items: [] })).expect(400);
    await request(app).post('/orders/quote').set(as(customer)).send(cart({ restaurantId: 'nope' })).expect(400);
    await request(app).post('/orders/quote').set(as(customer)).send(cart({ address: { label: 'x', lat: 999, lng: 0 } })).expect(400);
  });
});

describe('POST /orders', () => {
  it('requires a payment method', async () => {
    const res = await request(app).post('/orders').set(as(customer)).send(cart()).expect(400);
    expect(res.body.error.message).toMatch(/paymentType/);
  });

  it('refuses when the total the customer saw is out of date', async () => {
    const res = await request(app)
      .post('/orders')
      .set(as(customer))
      .send(cart({ paymentType: 'momo', expectedTotal: 1 }))
      .expect(409);
    expect(res.body.error.message).toMatch(/Prices changed/);
  });

  it('places the order: server price, placed status, hashed PIN, allergy snapshot', async () => {
    const quote = (await request(app).post('/orders/quote').set(as(customer)).send(cart())).body.quote;
    const res = await request(app)
      .post('/orders')
      .set(as(customer))
      .send(cart({ paymentType: 'momo', expectedTotal: quote.pricing.total, specialInstructions: 'Ring twice' }))
      .expect(201);

    const { order, pin } = res.body;
    expect(pin).toMatch(/^\d{4}$/);
    expect(order.pinHash).toBeUndefined(); // never sent to clients
    expect(order.status).toBe('placed');
    expect(order.events).toEqual([expect.objectContaining({ type: 'status', status: 'placed' })]);
    expect(order.pricing.total).toBe(quote.pricing.total);
    expect(order.customerAllergies).toEqual(['peanuts']);
    expect(order.paymentMethod).toEqual({ type: 'momo', label: 'MTN MoMo •••• 0291' });
    expect(order.address.landmark).toBe('Call me at the main gate');
    expect(order.items[0].specialInstructions).toBe('No chilli please');
    expect(new Date(order.eta).getTime()).toBeGreaterThan(Date.now());

    // Only the hash is stored, and it matches the PIN that was returned.
    const stored = await OrderModel.findById(order.id);
    expect(stored!.pinHash).not.toBe(pin);
    expect(await bcrypt.compare(pin, stored!.pinHash!)).toBe(true);
  });

  it('ignores any price sent by the app', async () => {
    const res = await request(app)
      .post('/orders')
      .set(as(customer))
      .send({ ...cart({ paymentType: 'card' }), pricing: { total: 1 } })
      .expect(400); // unknown fields are rejected outright
    expect(res.body.error.message).toMatch(/Unknown field/);
  });
});

describe('GET /orders', () => {
  it("lists only the customer's own orders, and hides others' orders", async () => {
    const list = await request(app).get('/orders').set(as(customer)).expect(200);
    expect(list.body.orders.length).toBeGreaterThan(0);
    expect(list.body.orders[0].restaurantId.name).toBe('Golden Wok');

    const id = list.body.orders[0].id;
    await request(app).get(`/orders/${id}`).set(as(customer)).expect(200);

    // Another customer gets a 404, not the order.
    const other = await request(app)
      .post('/auth/register')
      .send({ name: 'Other Customer', email: 'other@demo.com', password: 'secret123' });
    await request(app).get(`/orders/${id}`).set(as(other.body.token)).expect(404);
    const theirs = await request(app).get('/orders').set(as(other.body.token)).expect(200);
    expect(theirs.body.orders).toEqual([]);
  });
});
