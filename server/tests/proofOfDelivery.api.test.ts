import fs from 'fs';

import request from 'supertest';

import { createApp } from '../src/app';
import { uploadDir } from '../src/config/uploads';
import { CourierModel, OrderModel, RestaurantModel, UserModel } from '../src/models';
import { seedDatabase } from '../src/seed/seed';
import { connectTestDb, disconnectTestDb } from './helpers/db';
import { as, login, placeOrder } from './helpers/orders';

const app = createApp();
let customer: string;
let other: string;
let kofi: string; // courier@demo.com: the demo controls send couriers to this account first
let ama: string; // another courier, not on these orders
let kitchen: string; // restaurant@demo.com manages Golden Wok
let agent: string;

// Smallest valid PNG (1×1).
const png = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
);

beforeAll(async () => {
  await connectTestDb('pod-test');
  await seedDatabase();
  [customer, kofi, ama, kitchen, agent] = await Promise.all(
    ['customer@demo.com', 'courier@demo.com', 'courier2@demo.com', 'restaurant@demo.com', 'agent@demo.com'].map((e) => login(app, e)),
  );
  other = (await request(app).post('/auth/register').send({ name: 'Other One', email: 'other@demo.com', password: 'secret123' }))
    .body.token;
});

afterAll(async () => {
  await disconnectTestDb();
  fs.rmSync(uploadDir, { recursive: true, force: true });
});

const freeCouriers = () => CourierModel.updateMany({}, { available: true });
const demo = (id: string, action: string) => request(app).post(`/demo/orders/${id}/${action}`).set(as(customer)).send({});

/** An order with Kofi at the door, and its PIN. */
async function atDoor() {
  await freeCouriers();
  const { order, pin } = await placeOrder(app, customer);
  await demo(order.id, 'arrive').expect(200);
  return { id: order.id, pin };
}

describe('POST /orders/:id/verify-pin (FR-3.2)', () => {
  it('delivers with the right PIN, once; the PIN then expires', async () => {
    const { id, pin } = await atDoor();
    const current = (await request(app).get('/courier/orders/current').set(as(kofi)).expect(200)).body.order;
    expect(current.id).toBe(id);
    expect(current.pin).toEqual({ attemptsLeft: 5, locked: false, used: false });
    expect(JSON.stringify(current)).not.toMatch(/pinHash|phone/);

    const res = await request(app).post(`/orders/${id}/verify-pin`).set(as(kofi)).send({ pin }).expect(200);
    expect(res.body.order.status).toBe('delivered');
    expect(res.body.order.deliveredWith).toBe('pin');

    const stored = (await OrderModel.findById(id))!;
    expect(stored.pinUsedAt).toBeDefined();
    expect(stored.pinHash).toBeUndefined();

    const again = await request(app).post(`/orders/${id}/verify-pin`).set(as(kofi)).send({ pin }).expect(400);
    expect(again.body.error.code).toBe('pin_used');

    // The courier is free again, the delivery counts for the customer's loyalty, the customer sees it.
    const courier = (await CourierModel.findById(stored.courierId))!;
    expect(courier.available).toBe(true);
    expect(courier.deliveries).toBeGreaterThan(0);
    const view = (await request(app).get(`/orders/${id}`).set(as(customer)).expect(200)).body.order;
    expect(view.status).toBe('delivered');
    expect(view.pinHash).toBeUndefined();
  });

  it('counts wrong PINs and locks after 5, leaving only the photo', async () => {
    const { id, pin } = await atDoor();
    const wrong = pin === '0000' ? '1111' : '0000';
    for (let left = 4; left >= 0; left--) {
      const r = await request(app).post(`/orders/${id}/verify-pin`).set(as(kofi)).send({ pin: wrong }).expect(400);
      expect(r.body.error.code).toBe('pin_wrong');
      expect(r.body.error.details.attemptsLeft).toBe(left);
    }
    const locked = await request(app).post(`/orders/${id}/verify-pin`).set(as(kofi)).send({ pin }).expect(400);
    expect(locked.body.error.code).toBe('pin_locked');
    expect((await OrderModel.findById(id))!.status).toBe('arriving');

    await request(app).post(`/orders/${id}/proof-photo`).set(as(kofi)).attach('photo', png, 'door.png').expect(201);
  });

  it('only the assigned courier, only after pick-up, 4 digits', async () => {
    await freeCouriers();
    const { order, pin } = await placeOrder(app, customer);
    await demo(order.id, 'assign-courier').expect(200);
    const early = await request(app).post(`/orders/${order.id}/verify-pin`).set(as(kofi)).send({ pin }).expect(400);
    expect(early.body.error.code).toBe('pin_not_ready');

    await demo(order.id, 'arrive').expect(200);
    await request(app).post(`/orders/${order.id}/verify-pin`).set(as(ama)).send({ pin }).expect(404);
    await request(app).post(`/orders/${order.id}/verify-pin`).set(as(customer)).send({ pin }).expect(403);
    await request(app).post(`/orders/${order.id}/verify-pin`).set(as(kitchen)).send({ pin }).expect(403);
    const bad = await request(app).post(`/orders/${order.id}/verify-pin`).set(as(kofi)).send({ pin: '12a4' }).expect(400);
    expect(bad.body.error.code).toBe('pin_format');
    expect((await OrderModel.findById(order.id))!.pinAttempts).toBe(0); // format errors don't use a try
  });
});

describe('POST /orders/:id/proof-photo (FR-3.3)', () => {
  it('delivers with a photo that only people on the order can see', async () => {
    const { id } = await atDoor();
    await request(app).post(`/orders/${id}/proof-photo`).set(as(kofi)).expect(400); // no file
    await request(app)
      .post(`/orders/${id}/proof-photo`)
      .set(as(kofi))
      .attach('photo', Buffer.from('not an image'), { filename: 'x.txt', contentType: 'text/plain' })
      .expect(400);

    const res = await request(app).post(`/orders/${id}/proof-photo`).set(as(kofi)).attach('photo', png, 'door.png').expect(201);
    expect(res.body.order.deliveredWith).toBe('photo');

    const view = (await request(app).get(`/orders/${id}`).set(as(customer)).expect(200)).body.order;
    expect(view.proofPhotoUrl).toBe(`/orders/${id}/proof-photo`);
    expect(view.proofPhotoFile).toBeUndefined();

    const img = await request(app).get(`/orders/${id}/proof-photo`).set(as(customer)).expect(200);
    expect(img.headers['content-type']).toBe('image/png');
    await request(app).get(`/orders/${id}/proof-photo`).set(as(agent)).expect(200);
    await request(app).get(`/orders/${id}/proof-photo`).set(as(other)).expect(404);
    await request(app).get(`/orders/${id}/proof-photo`).expect(401);

    // Delivered: no second photo, no PIN.
    await request(app).post(`/orders/${id}/proof-photo`).set(as(kofi)).attach('photo', png, 'again.png').expect(400);
  });

  it('refuses before pick-up without keeping the file', async () => {
    await freeCouriers();
    const { order } = await placeOrder(app, customer);
    await demo(order.id, 'assign-courier').expect(200);
    const before = fs.existsSync(`${uploadDir}/proofs`) ? fs.readdirSync(`${uploadDir}/proofs`).length : 0;
    await request(app).post(`/orders/${order.id}/proof-photo`).set(as(kofi)).attach('photo', png, 'door.png').expect(400);
    const after = fs.existsSync(`${uploadDir}/proofs`) ? fs.readdirSync(`${uploadDir}/proofs`).length : 0;
    expect(after).toBe(before);
  });
});

describe('FR-3.5: never delivered without a PIN or a photo', () => {
  it('the Order model refuses the save, whatever code path tries', async () => {
    const { id } = await atDoor();
    const o = (await OrderModel.findById(id))!;
    o.status = 'delivered';
    await expect(o.save()).rejects.toThrow(/PIN or a proof photo/);

    const o2 = (await OrderModel.findById(id))!;
    o2.status = 'delivered';
    o2.deliveredWith = 'pin'; // claims a PIN that was never used
    await expect(o2.save()).rejects.toThrow(/PIN or a proof photo/);
    expect((await OrderModel.findById(id))!.status).toBe('arriving');
  });
});

describe('restaurant: checklist and Mark ready (FR-3.4)', () => {
  it('refuses "ready" until every item is ticked', async () => {
    await freeCouriers();
    const { order } = await placeOrder(app, customer);
    const url = `/orders/${order.id}`;

    // Allergies are on the kitchen's queue.
    const queue = (await request(app).get('/restaurant/orders').set(as(kitchen)).expect(200)).body.orders;
    const mine = queue.find((o: { id: string }) => o.id === order.id);
    expect(mine.customerAllergies).toEqual(['peanuts']);
    expect(mine.markReady.allowed).toBe(false);

    await request(app).post(`${url}/ready`).set(as(kitchen)).expect(400); // not accepted yet
    await request(app).post(`${url}/accept`).set(as(kitchen)).expect(200);
    await request(app).post(`${url}/accept`).set(as(kitchen)).expect(400);

    const refused = await request(app).post(`${url}/ready`).set(as(kitchen)).expect(400);
    expect(refused.body.error.message).toMatch(/Tick every item/);

    const itemId = mine.items[0].id;
    await request(app).patch(`${url}/items/${itemId}`).set(as(kitchen)).send({ checked: 'yes' }).expect(400);
    await request(app).patch(`${url}/items/000000000000000000000000`).set(as(kitchen)).send({ checked: true }).expect(404);
    const ticked = (await request(app).patch(`${url}/items/${itemId}`).set(as(kitchen)).send({ checked: true }).expect(200)).body.order;
    expect(ticked.items.every((i: { checked: boolean }) => i.checked)).toBe(true);
    expect(ticked.markReady.allowed).toBe(true);

    const restaurant = (await RestaurantModel.findOne({ name: 'Golden Wok' }))!;
    const historyBefore = restaurant.prepHistoryMinutes.length;
    // The kitchen took 12 minutes: that real prep time feeds the next predictions (FR-2.1).
    await OrderModel.updateOne({ _id: order.id }, { acceptedAt: new Date(Date.now() - 12 * 60_000) });
    const ready = (await request(app).post(`${url}/ready`).set(as(kitchen)).expect(200)).body.order;
    expect(ready.status).toBe('ready');
    const history = (await RestaurantModel.findById(restaurant._id))!.prepHistoryMinutes;
    expect(history.length).toBe(historyBefore + 1);
    expect(history.at(-1)).toBe(12);

    // Checklist is closed now.
    await request(app).patch(`${url}/items/${itemId}`).set(as(kitchen)).send({ checked: false }).expect(400);
  });

  it('only this restaurant’s staff', async () => {
    const { order } = await placeOrder(app, customer);
    // Move the staff account to another restaurant: now it's a stranger to this order.
    const otherRestaurant = (await RestaurantModel.findOne({ name: { $ne: 'Golden Wok' } }))!;
    const staff = (await UserModel.findOne({ email: 'restaurant@demo.com' }))!;
    const home = staff.restaurantId;
    await UserModel.updateOne({ _id: staff._id }, { restaurantId: otherRestaurant._id });
    try {
      await request(app).post(`/orders/${order.id}/accept`).set(as(kitchen)).expect(404);
      const queue = (await request(app).get('/restaurant/orders').set(as(kitchen)).expect(200)).body.orders;
      expect(queue.some((o: { id: string }) => o.id === order.id)).toBe(false);
    } finally {
      await UserModel.updateOne({ _id: staff._id }, { restaurantId: home });
    }
    await request(app).post(`/orders/${order.id}/accept`).set(as(kofi)).expect(404); // courier not on it
    await request(app).get('/restaurant/orders').set(as(customer)).expect(403);
  });
});

describe('courier: pick-up', () => {
  it('collects the food once it is ready', async () => {
    await freeCouriers();
    const { order } = await placeOrder(app, customer);
    await demo(order.id, 'assign-courier').expect(200);
    await request(app).post(`/orders/${order.id}/pickup`).set(as(kofi)).expect(400); // not ready

    await request(app).post(`/orders/${order.id}/accept`).set(as(kitchen)).expect(200);
    const queue = (await request(app).get('/restaurant/orders').set(as(kitchen))).body.orders;
    for (const item of queue.find((o: { id: string }) => o.id === order.id).items) {
      await request(app).patch(`/orders/${order.id}/items/${item.id}`).set(as(kitchen)).send({ checked: true }).expect(200);
    }
    await request(app).post(`/orders/${order.id}/ready`).set(as(kitchen)).expect(200);

    const res = await request(app).post(`/orders/${order.id}/pickup`).set(as(kofi)).expect(200);
    expect(res.body.order.status).toBe('picked_up');
    expect(res.body.order.tracking.leg).toBe('to_customer');
    await request(app).get('/courier/orders/current').set(as(customer)).expect(403);
    const none = (await request(app).get('/courier/orders/current').set(as(ama)).expect(200)).body;
    expect(none.order).toBeNull();
  });
});
