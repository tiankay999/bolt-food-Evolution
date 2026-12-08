import request from 'supertest';

import { createApp } from '../src/app';
import { env } from '../src/config/env';
import { CourierModel, OrderModel, UserModel } from '../src/models';
import { seedDatabase } from '../src/seed/seed';
import { tick } from '../src/services/simulator';
import { connectTestDb, disconnectTestDb } from './helpers/db';
import { as, login, placeOrder } from './helpers/orders';

const app = createApp();
let customer: string;
let other: string;
let agent: string;
let restaurant: string;
let courier: string;

beforeAll(async () => {
  await connectTestDb('tracking-test');
  await seedDatabase();
  [customer, agent, restaurant, courier] = await Promise.all(
    ['customer@demo.com', 'agent@demo.com', 'restaurant@demo.com', 'courier@demo.com'].map((e) => login(app, e)),
  );
  other = (await request(app).post('/auth/register').send({ name: 'Other One', email: 'other@demo.com', password: 'secret123' }))
    .body.token;
});

afterAll(disconnectTestDb);

const get = async (id: string, token = customer) => (await request(app).get(`/orders/${id}`).set(as(token)).expect(200)).body.order;
const demo = (id: string, action: string, token = customer, body = {}) =>
  request(app).post(`/demo/orders/${id}/${action}`).set(as(token)).send(body);
const cancelAll = () =>
  OrderModel.updateMany({ status: { $nin: ['delivered', 'cancelled'] } }, { status: 'cancelled' }).then(() =>
    CourierModel.updateMany({}, { available: true }),
  );

describe('placing an order plans dispatch (FR-2.2)', () => {
  it('stores the promise, the original address and a dispatch time that meets the 5-minute target', async () => {
    const { order } = await placeOrder(app, customer);
    const o = await OrderModel.findById(order.id);
    expect(o!.promisedEta!.getTime()).toBeGreaterThanOrEqual(o!.eta!.getTime());
    expect(o!.originalAddress!.label).toBe(o!.address.label);
    expect(o!.dispatchAt!.getTime()).toBeGreaterThanOrEqual(o!.createdAt.getTime());
    expect(o!.dispatchAt!.getTime()).toBeLessThanOrEqual(o!.predictedReadyAt!.getTime());

    const view = await get(order.id);
    expect(view.restaurant.name).toBe('Golden Wok');
    expect(view.lateMinutes).toBe(0);
    expect(view.courier).toBeNull();
    // Fix #3: free cancel is locked and says when it unlocks (promise + 10 min).
    expect(view.rules.freeCancel.allowed).toBe(false);
    expect(new Date(view.rules.freeCancel.unlocksAt).getTime()).toBe(o!.promisedEta!.getTime() + 10 * 60_000);
    expect(view.rules.changeAddress.allowed).toBe(true);
    expect(view.rules.chatRestaurant.allowed).toBe(true);
    expect(view.rules.chatCourier.allowed).toBe(false);
    await cancelAll();
  });
});

describe('simulator', () => {
  it('moves the order through every status and the courier along the route', async () => {
    const { order } = await placeOrder(app, customer);
    let o = (await OrderModel.findById(order.id))!;
    const t0 = o.createdAt.getTime();

    await tick(new Date(t0 + 61_000));
    o = (await OrderModel.findById(order.id))!;
    expect(o.status).toBe('accepted');

    await tick(new Date(t0 + 92_000));
    o = (await OrderModel.findById(order.id))!;
    expect(o.status).toBe('preparing');

    // Food ready; dispatch time has passed, so a courier is on the way to the branch.
    await tick(new Date(o.predictedReadyAt!.getTime() + 1000));
    o = (await OrderModel.findById(order.id))!;
    expect(o.status).toBe('ready');
    expect(o.items.every((i) => i.checked)).toBe(true);
    expect(o.courierId).toBeDefined();
    expect(o.tracking!.leg).toBe('to_branch');
    expect(await CourierModel.countDocuments({ _id: o.courierId, available: false })).toBe(1);

    // Courier reaches the branch and picks up.
    await tick(new Date(o.tracking!.endAt.getTime() + 1000));
    o = (await OrderModel.findById(order.id))!;
    expect(o.status).toBe('picked_up');
    expect(o.tracking!.leg).toBe('to_customer');

    // Halfway: the courier marker is between the branch and the customer.
    const { from, to, startAt, endAt } = o.tracking!;
    const mid = new Date((startAt.getTime() + endAt.getTime()) / 2);
    await tick(mid);
    const c = (await CourierModel.findById(o.courierId))!;
    expect(c.location.lat).toBeCloseTo((from.lat + to.lat) / 2, 4);

    await tick(new Date(endAt.getTime() + 1000));
    o = (await OrderModel.findById(order.id))!;
    expect(o.status).toBe('arriving');
    expect(o.tracking!.leg).toBe('at_door');
    // No status gaps in the history.
    expect(o.events.filter((e) => e.type === 'status').map((e) => e.status)).toEqual([
      'placed', 'accepted', 'preparing', 'ready', 'picked_up', 'arriving',
    ]);
    await cancelAll();
  });
});

describe('POST /orders/:id/cancel (FR-1.3)', () => {
  it('refuses before the order is 10 minutes late, then cancels with a full refund', async () => {
    const { order } = await placeOrder(app, customer);
    const refused = await request(app).post(`/orders/${order.id}/cancel`).set(as(customer)).expect(400);
    expect(refused.body.error.message).toMatch(/10 minutes late/);

    // Demo: late, but still inside the grace period → still locked, with an unlock time.
    const late = (await demo(order.id, 'make-late', customer, { minutes: 15 }).expect(200)).body.order;
    expect(late.lateMinutes).toBeGreaterThan(0);
    expect(late.rules.freeCancel.allowed).toBe(false);

    // Demo: past the grace period → unlocked.
    const past = (await demo(order.id, 'make-late', customer, { minutes: 5, pastGrace: true }).expect(200)).body.order;
    expect(past.rules.freeCancel.allowed).toBe(true);

    const res = await request(app).post(`/orders/${order.id}/cancel`).set(as(customer)).expect(200);
    expect(res.body.order.status).toBe('cancelled');
    expect(res.body.order.refund).toEqual(
      expect.objectContaining({ amount: res.body.order.pricing.total, method: 'original', status: 'completed' }),
    );
    await request(app).post(`/orders/${order.id}/cancel`).set(as(customer)).expect(400);
    await request(app).post(`/orders/${order.id}/cancel`).set(as(other)).expect(404);
  });

  it('refuses once the courier has the food, even when very late', async () => {
    const { order } = await placeOrder(app, customer);
    await demo(order.id, 'arrive').expect(200);
    await OrderModel.updateOne({ _id: order.id }, { promisedEta: new Date(Date.now() - 3600_000) });
    const res = await request(app).post(`/orders/${order.id}/cancel`).set(as(customer)).expect(400);
    expect(res.body.error.message).toMatch(/courier already has your food/);
    await cancelAll();
  });
});

describe('PATCH /orders/:id/address (FR-1.4)', () => {
  const newAddress = { label: 'Night Market, Legon', lat: 5.655, lng: -0.182, landmark: 'Blue kiosk' };

  it('changes the address while no courier is close', async () => {
    const { order } = await placeOrder(app, customer);
    const res = await request(app).patch(`/orders/${order.id}/address`).set(as(customer)).send({ address: newAddress }).expect(200);
    expect(res.body.order.address.label).toBe('Night Market, Legon');
    expect(res.body.order.originalAddress.label).toBe('Legon Hall, Annex B');
    expect(res.body.order.events.map((e: { type: string }) => e.type)).toContain('address_changed');
  });

  it('refuses when the courier is within 1 km, and validates input', async () => {
    const { order } = await placeOrder(app, customer);
    await request(app).patch(`/orders/${order.id}/address`).set(as(customer)).send({ address: { lat: 1 } }).expect(400);
    const atDoor = (await demo(order.id, 'arrive').expect(200)).body.order;
    expect(atDoor.rules.changeAddress.allowed).toBe(false);
    const res = await request(app).patch(`/orders/${order.id}/address`).set(as(customer)).send({ address: newAddress }).expect(400);
    expect(res.body.error.message).toMatch(/less than 1 km/);
    await cancelAll();
  });
});

describe('branch change (FR-1.6)', () => {
  it('accept moves the order to the new branch', async () => {
    const { order } = await placeOrder(app, customer);
    await request(app).post(`/orders/${order.id}/branch-decision`).set(as(customer)).send({ decision: 'accept' }).expect(400);

    const proposed = (await demo(order.id, 'branch-change').expect(200)).body.order;
    expect(proposed.branchChange.secondsLeft).toBeLessThanOrEqual(180);
    expect(proposed.branchChange.secondsLeft).toBeGreaterThan(170);
    await demo(order.id, 'branch-change').expect(400); // one at a time

    await request(app).post(`/orders/${order.id}/branch-decision`).set(as(customer)).send({ decision: 'maybe' }).expect(400);
    const res = await request(app).post(`/orders/${order.id}/branch-decision`).set(as(customer)).send({ decision: 'accept' }).expect(200);
    expect(res.body.order.branchId).toBe(proposed.branchChange.toBranch.id);
    expect(res.body.order.branch.name).toBe(proposed.branchChange.toBranch.name);
    expect(res.body.order.branchChange).toBeNull();
    await cancelAll();
  });

  it('cancel refunds in full', async () => {
    const { order } = await placeOrder(app, customer);
    await demo(order.id, 'branch-change').expect(200);
    const res = await request(app).post(`/orders/${order.id}/branch-decision`).set(as(customer)).send({ decision: 'cancel' }).expect(200);
    expect(res.body.order.status).toBe('cancelled');
    expect(res.body.order.refund.amount).toBe(res.body.order.pricing.total);
  });

  it('no answer within 3 minutes → auto-cancel with full refund', async () => {
    const { order } = await placeOrder(app, customer);
    await demo(order.id, 'branch-change').expect(200);
    const o = (await OrderModel.findById(order.id))!;
    await tick(new Date(o.branchChange!.expiresAt.getTime() + 1000));
    const after = (await OrderModel.findById(order.id))!;
    expect(after.status).toBe('cancelled');
    expect(after.branchChange!.status).toBe('expired');
    expect(after.refund!.amount).toBe(after.pricing.total);
    expect(after.events.map((e) => e.type)).toContain('branch_change_expired');
  });
});

describe('order chat (FR-1.1 / 1.2)', () => {
  it('customer ↔ restaurant until ready, customer ↔ courier from pick-up', async () => {
    const { order } = await placeOrder(app, customer);
    const url = (thread: string) => `/orders/${order.id}/chat/${thread}`;

    await request(app).post(url('restaurant')).set(as(customer)).send({ text: 'Extra napkins please' }).expect(201);
    await request(app).post(url('restaurant')).set(as(restaurant)).send({ text: 'Sure!' }).expect(201);
    const history = (await request(app).get(url('restaurant')).set(as(restaurant)).expect(200)).body;
    expect(history.messages.map((m: { text: string }) => m.text)).toEqual(['Extra napkins please', 'Sure!']);
    expect(history.messages[1].senderRole).toBe('restaurant');

    // Not yet: courier chat; never: agents sending, strangers, wrong thread.
    const early = await request(app).post(url('courier')).set(as(customer)).send({ text: 'Hi' }).expect(400);
    expect(early.body.error.message).toMatch(/picks up/);
    const agentView = (await request(app).get(url('restaurant')).set(as(agent)).expect(200)).body;
    expect(agentView.canSend).toBe(false);
    await request(app).post(url('restaurant')).set(as(agent)).send({ text: 'x' }).expect(403);
    await request(app).get(url('restaurant')).set(as(other)).expect(404);
    await request(app).get(url('courier')).set(as(restaurant)).expect(403);
    await request(app).get(url('pigeon')).set(as(customer)).expect(400);
    await request(app).post(url('restaurant')).set(as(customer)).send({ text: '   ' }).expect(400);

    // Courier picks up: restaurant chat closes, courier chat opens.
    await demo(order.id, 'arrive').expect(200);
    await request(app).post(url('restaurant')).set(as(customer)).send({ text: 'late q' }).expect(400);
    await request(app).post(url('courier')).set(as(customer)).send({ text: 'Blue gate' }).expect(201);

    const assigned = (await OrderModel.findById(order.id))!;
    const courierDoc = (await CourierModel.findById(assigned.courierId))!;
    const courierUser = (await UserModel.findById(courierDoc.userId))!;
    const courierToken = await login(app, courierUser.email);
    await request(app).post(url('courier')).set(as(courierToken)).send({ text: 'On my way' }).expect(201);
    // A courier who isn't on this order can't read it.
    if (courierUser.email !== 'courier@demo.com') await request(app).get(url('courier')).set(as(courier)).expect(404);
    await cancelAll();
  });
});

describe('demo controls access', () => {
  it('agents on any order; customers only on their own; nobody else', async () => {
    const { order } = await placeOrder(app, customer);
    await demo(order.id, 'make-late', courier).expect(403);
    await demo(order.id, 'make-late', other).expect(404);
    await demo(order.id, 'make-late', customer, { minutes: 0 }).expect(400);
    await demo(order.id, 'assign-courier', agent).expect(200);
    await demo(order.id, 'assign-courier', agent).expect(400);
  });

  it('customers lose access when demo mode is off', async () => {
    const { order } = await placeOrder(app, customer);
    env.demoMode = false;
    try {
      const res = await demo(order.id, 'make-late').expect(403);
      expect(res.body.error.message).toMatch(/turned off/);
      await demo(order.id, 'make-late', agent).expect(200);
    } finally {
      env.demoMode = true;
    }
    await cancelAll();
  });
});
