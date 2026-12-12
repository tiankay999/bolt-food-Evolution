import mongoose from 'mongoose';
import request from 'supertest';

import { createApp } from '../src/app';
import { MenuItemModel } from '../src/models';
import { seedDatabase } from '../src/seed/seed';
import { connectTestDb, disconnectTestDb } from './helpers/db';

const app = createApp();
let token: string;
let kungPaoId: string;

beforeAll(async () => {
  await connectTestDb('catalog-test');
  await seedDatabase();

  const login = await request(app).post('/auth/login').send({ email: 'customer@demo.com', password: 'demo1234' });
  token = login.body.token;
  kungPaoId = String((await MenuItemModel.findOne({ name: 'Kung Pao Chicken' }))!._id);
});

afterAll(async () => {
  await disconnectTestDb();
});

const auth = () => ({ Authorization: `Bearer ${token}` });

describe('GET /restaurants', () => {
  it('requires a token', async () => {
    await request(app).get('/restaurants').expect(401);
  });

  it('lists all restaurants with branch, fee and ETA, quickest first', async () => {
    const res = await request(app).get('/restaurants').set(auth()).expect(200);
    const list = res.body.restaurants;
    expect(list).toHaveLength(6);
    for (const r of list) {
      expect(Number.isInteger(r.deliveryFee)).toBe(true);
      expect(r.etaMinutes.max).toBeGreaterThan(r.etaMinutes.min);
      expect(r.branch).toEqual(expect.objectContaining({ id: expect.any(String), name: expect.any(String) }));
    }
    const mins = list.map((r: { etaMinutes: { min: number } }) => r.etaMinutes.min);
    expect(mins).toEqual([...mins].sort((a, b) => a - b));
  });

  it("uses the customer's first saved address by default (Legon → Campus Bites is closest)", async () => {
    const res = await request(app).get('/restaurants').set(auth()).expect(200);
    expect(res.body.restaurants[0].name).toBe('Campus Bites');
  });

  it('picks the nearest branch for ?lat&lng', async () => {
    const osu = await request(app).get('/restaurants?lat=5.556&lng=-0.182').set(auth()).expect(200);
    const wok = osu.body.restaurants.find((r: { name: string }) => r.name === 'Golden Wok');
    expect(wok.branch.name).toMatch(/Osu/);
  });

  it('rejects bad coordinates', async () => {
    await request(app).get('/restaurants?lat=abc&lng=1').set(auth()).expect(400);
  });
});

describe('GET /restaurants/:id', () => {
  it('returns the menu with allergy warnings for the peanut-allergic customer', async () => {
    const list = await request(app).get('/restaurants').set(auth());
    const wok = list.body.restaurants.find((r: { name: string }) => r.name === 'Golden Wok');
    const res = await request(app).get(`/restaurants/${wok.id}`).set(auth()).expect(200);

    expect(res.body.restaurant.branches).toHaveLength(2);
    const kp = res.body.menu.find((m: { name: string }) => m.name === 'Kung Pao Chicken');
    expect(kp.allergyWarnings).toEqual(['peanuts']);
    const rice = res.body.menu.find((m: { name: string }) => m.name === 'Vegetable Fried Rice');
    expect(rice.allergyWarnings).toEqual([]);
  });

  it('404s for unknown or malformed ids', async () => {
    await request(app).get(`/restaurants/${new mongoose.Types.ObjectId()}`).set(auth()).expect(404);
    await request(app).get('/restaurants/not-an-id').set(auth()).expect(404);
  });
});

describe('GET /menu-items/:id', () => {
  it('returns the item, its restaurant and warnings', async () => {
    const res = await request(app).get(`/menu-items/${kungPaoId}`).set(auth()).expect(200);
    expect(res.body.item.basePrice).toBe(4500);
    expect(res.body.item.rating).toBeGreaterThan(0);
    expect(res.body.item.allergyWarnings).toEqual(['peanuts']);
    expect(res.body.restaurant.name).toBe('Golden Wok');
  });
});

describe('POST /menu-items/:id/price', () => {
  it('Figma fix #1: removing peanuts → GH¢40 and no allergy warning', async () => {
    const res = await request(app)
      .post(`/menu-items/${kungPaoId}/price`)
      .set(auth())
      .send({ customizations: [{ action: 'remove', ingredient: 'Roasted peanuts' }] })
      .expect(200);
    expect(res.body.unitPrice).toBe(4000);
    expect(res.body.customizations[0].priceDelta).toBe(-500);
    expect(res.body.allergyWarnings).toEqual([]);
  });

  it('rejects removing a required ingredient', async () => {
    const res = await request(app)
      .post(`/menu-items/${kungPaoId}/price`)
      .set(auth())
      .send({ customizations: [{ action: 'remove', ingredient: 'Chicken' }] })
      .expect(400);
    expect(res.body.error.message).toMatch(/required/);
  });
});

describe('PATCH /me isStudent', () => {
  it('toggles student status and rejects non-booleans', async () => {
    const off = await request(app).patch('/me').set(auth()).send({ isStudent: false }).expect(200);
    expect(off.body.user.isStudent).toBe(false);
    await request(app).patch('/me').set(auth()).send({ isStudent: 'yes' }).expect(400);
    const on = await request(app).patch('/me').set(auth()).send({ isStudent: true }).expect(200);
    expect(on.body.user.isStudent).toBe(true);
  });
});

describe('GET /menu-items (dish search)', () => {
  it('requires a token', async () => {
    await request(app).get('/menu-items').expect(401);
  });

  it('finds dishes by name across restaurants, with restaurant and photo', async () => {
    const res = await request(app).get('/menu-items').query({ q: 'shawarma' }).set(auth()).expect(200);
    const names = res.body.items.map((i: { name: string }) => i.name);
    expect(names).toEqual(expect.arrayContaining(['Chicken Shawarma', 'Beef Shawarma']));
    for (const item of res.body.items) {
      expect(item.restaurant).toEqual(expect.objectContaining({ id: expect.any(String), name: 'Accra Grill House' }));
      expect(item.photo).toMatch(/^\/static\/food\/.+\.jpg$/);
    }
  });

  it('filters by restaurant cuisine and flags the customer allergies', async () => {
    const res = await request(app).get('/menu-items').query({ cuisine: 'chinese', limit: 50 }).set(auth()).expect(200);
    expect(res.body.items.length).toBe(7);
    expect(res.body.items.every((i: { restaurant: { cuisine: string } }) => i.restaurant.cuisine === 'Chinese')).toBe(true);
    const kungPao = res.body.items.find((i: { name: string }) => i.name === 'Kung Pao Chicken');
    expect(kungPao.allergyWarnings).toContain('peanuts');
  });

  it('treats the query as plain text, not a pattern', async () => {
    const res = await request(app).get('/menu-items').query({ q: '.*' }).set(auth()).expect(200);
    expect(res.body.items).toEqual([]);
  });

  it('returns top-rated dishes when there is no query, capped by limit', async () => {
    const res = await request(app).get('/menu-items').query({ limit: 5 }).set(auth()).expect(200);
    expect(res.body.items).toHaveLength(5);
    const ratings = res.body.items.map((i: { rating: number }) => i.rating);
    expect([...ratings].sort((a, b) => b - a)).toEqual(ratings);
  });
});
