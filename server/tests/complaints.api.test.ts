import fs from 'fs';

import request from 'supertest';

import { createApp } from '../src/app';
import { uploadDir } from '../src/config/uploads';
import { CourierModel, OrderModel, UserModel } from '../src/models';
import { seedDatabase } from '../src/seed/seed';
import { connectTestDb, disconnectTestDb } from './helpers/db';
import { as, login, placeOrder } from './helpers/orders';

const app = createApp();
let customer: string;
let other: string;
let kofi: string;
let agent: string;

const png = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
);

beforeAll(async () => {
  await connectTestDb('complaints-test');
  await seedDatabase();
  [customer, kofi, agent] = await Promise.all(['customer@demo.com', 'courier@demo.com', 'agent@demo.com'].map((e) => login(app, e)));
  other = (await request(app).post('/auth/register').send({ name: 'Other One', email: 'other@demo.com', password: 'secret123' }))
    .body.token;
});

afterAll(async () => {
  await disconnectTestDb();
  fs.rmSync(uploadDir, { recursive: true, force: true });
});

/** A delivered order (PIN path), delivered `hoursAgo` hours ago. */
async function delivered(hoursAgo = 0) {
  await CourierModel.updateMany({}, { available: true });
  const { order, pin } = await placeOrder(app, customer);
  await request(app).post(`/demo/orders/${order.id}/arrive`).set(as(customer)).expect(200);
  await request(app).post(`/orders/${order.id}/verify-pin`).set(as(kofi)).send({ pin }).expect(200);
  if (hoursAgo) await OrderModel.updateOne({ _id: order.id }, { deliveredAt: new Date(Date.now() - hoursAgo * 3600_000) });
  return order.id;
}

/** Multipart POST /complaints. */
function report(token: string, fields: Record<string, string>, photos = 0) {
  const req = request(app).post('/complaints').set(as(token));
  for (const [k, v] of Object.entries(fields)) req.field(k, v);
  for (let i = 0; i < photos; i++) req.attach('photos', png, `p${i}.png`);
  return req;
}
const say = (id: string, text: string, token = customer) => request(app).post(`/complaints/${id}/messages`).set(as(token)).send({ text });

describe('POST /complaints: the 24 h rule (FR-4.1)', () => {
  it('accepts a report within 24 h of delivery', async () => {
    const orderId = await delivered(23);
    const view = (await request(app).get(`/orders/${orderId}`).set(as(customer))).body.order;
    expect(view.rules.complain.allowed).toBe(true);
    const res = await report(customer, { orderId, type: 'cold_food', description: 'The jollof rice was cold' }).expect(201);
    expect(res.body.complaint.status).toBe('received');
  });

  it('refuses after 24 h', async () => {
    const orderId = await delivered(25);
    const res = await report(customer, { orderId, type: 'cold_food', description: 'The jollof rice was cold' }).expect(400);
    expect(res.body.error.message).toMatch(/24 hours after delivery/);
    const view = (await request(app).get(`/orders/${orderId}`).set(as(customer))).body.order;
    expect(view.rules.complain.allowed).toBe(false);
  });

  it('refuses orders that are not delivered, or not yours', async () => {
    const { order } = await placeOrder(app, customer);
    const res = await report(customer, { orderId: order.id, type: 'late_delivery', description: 'Still waiting for my food' }).expect(400);
    expect(res.body.error.message).toMatch(/once the order is delivered/);
    const orderId = await delivered();
    await report(other, { orderId, type: 'other', description: 'Something else went wrong' }).expect(404);
    await report(kofi, { orderId, type: 'other', description: 'Something else went wrong' }).expect(403);
  });

  it('validates type (Other included, fix #2), description, photos; one open report per order', async () => {
    const orderId = await delivered();
    await report(customer, { orderId, type: 'smelly', description: 'The food smelled odd' }).expect(400);
    await report(customer, { orderId, type: 'other', description: 'bad' }).expect(400);
    await report(customer, { orderId, type: 'other', description: 'Packaging was soaked' }, 4).expect(400);
    expect(fs.existsSync(`${uploadDir}/complaints`) ? fs.readdirSync(`${uploadDir}/complaints`) : []).toHaveLength(0);

    const res = await report(customer, { orderId, type: 'other', description: 'Packaging was soaked through' }, 2).expect(201);
    const c = res.body.complaint;
    expect(c.typeLabel).toBe('Other');
    expect(c.photoUrls).toHaveLength(2);
    expect(c.photos).toBeUndefined(); // file names stay on the server

    const img = await request(app).get(c.photoUrls[0]).set(as(customer)).expect(200);
    expect(img.headers['content-type']).toBe('image/png');
    await request(app).get(c.photoUrls[1]).set(as(agent)).expect(200);
    await request(app).get(c.photoUrls[0]).set(as(other)).expect(404);
    await request(app).get(`/complaints/${c.id}/photos/2`).set(as(customer)).expect(404);

    const dup = await report(customer, { orderId, type: 'cold_food', description: 'And it was cold too' }).expect(400);
    expect(dup.body.error.details.complaintId).toBe(c.id);
  });
});

describe('chatbot and escalation (FR-4.4 / 4.5)', () => {
  it('the bot answers, and after 3 exchanges a person takes over', async () => {
    const orderId = await delivered();
    const c = (await report(customer, { orderId, type: 'cold_food', description: 'Everything arrived cold' }).expect(201)).body.complaint;
    expect(c.messages.map((m: { senderRole: string }) => m.senderRole)).toEqual(['customer', 'bot']);
    expect(c.botExchanges).toBe(1);
    expect(c.escalated).toBe(false);
    expect(c.suggestions.length).toBeGreaterThan(0);

    // An agent can't jump in while the bot has it, and can't refund it yet.
    await say(c.id, 'Hello from support', agent).expect(400);
    await request(app).post(`/agent/complaints/${c.id}/refund`).set(as(agent)).send({ amount: 500 }).expect(400);

    const second = (await say(c.id, 'The waakye and the drink').expect(201)).body.complaint;
    expect(second.botExchanges).toBe(2);
    expect(second.status).toBe('received');

    const third = (await say(c.id, 'It is still not sorted').expect(201)).body.complaint;
    expect(third.escalated).toBe(true);
    expect(third.status).toBe('under_review');
    expect(third.escalationReason).toBe('bot_limit');
    expect(third.messages.at(-1).text).toMatch(/support agent/);
    expect(third.timeline.underReview).toBeTruthy();
    expect(third.suggestions).toEqual([]);

    // The bot stays quiet now: messages go to the agent.
    const fourth = (await say(c.id, 'Hello?').expect(201)).body.complaint;
    expect(fourth.messages.at(-1).senderRole).toBe('customer');

    const queue = (await request(app).get('/agent/complaints').set(as(agent)).expect(200)).body.complaints;
    expect(queue.map((q: { id: string }) => q.id)).toContain(c.id);
  });

  it('a missing order skips the bot', async () => {
    const orderId = await delivered();
    const c = (
      await report(customer, { orderId, type: 'missing_item', wholeOrderMissing: 'true', description: 'The app says delivered but nothing came' }).expect(201)
    ).body.complaint;
    expect(c.escalated).toBe(true);
    expect(c.escalationReason).toBe('missing_order');
    expect(c.botExchanges).toBe(0);
    const queue = (await request(app).get('/agent/complaints').set(as(agent))).body.complaints;
    expect(queue.find((q: { id: string }) => q.id === c.id).urgent).toBe(true);
    // The flag only goes with "Missing item".
    const orderId2 = await delivered();
    await report(customer, { orderId: orderId2, type: 'cold_food', wholeOrderMissing: 'true', description: 'Nothing came at all' }).expect(400);
  });

  it('a payment dispute mid-conversation escalates at once', async () => {
    const orderId = await delivered();
    const c = (await report(customer, { orderId, type: 'other', description: 'Something is off with this order' }).expect(201)).body.complaint;
    const after = (await say(c.id, 'MoMo charged me twice for it').expect(201)).body.complaint;
    expect(after.escalated).toBe(true);
    expect(after.escalationReason).toBe('payment_dispute');
    expect(after.botExchanges).toBe(1);
  });
});

describe('agent: refund and resolve (FR-4.6)', () => {
  async function escalatedComplaint() {
    const orderId = await delivered();
    const c = (await report(customer, { orderId, type: 'missing_item', wholeOrderMissing: 'true', description: 'My order never arrived' }).expect(201))
      .body.complaint;
    return c as { id: string; order: { total: number } };
  }

  it('refunds to the original payment method by default', async () => {
    const c = await escalatedComplaint();
    expect((await request(app).get(`/complaints/${c.id}`).set(as(customer))).body.complaint.refundMethod).toBe('original');
    const res = await request(app).post(`/agent/complaints/${c.id}/refund`).set(as(agent)).send({ amount: c.order.total }).expect(200);
    expect(res.body.complaint.resolution).toEqual(expect.objectContaining({ refundAmount: c.order.total, refundMethod: 'original' }));
    expect(res.body.complaint.messages.at(-1).text).toMatch(/MTN MoMo/);
    const order = (await OrderModel.findById(res.body.complaint.order.id))!;
    expect(order.refund).toEqual(expect.objectContaining({ amount: c.order.total, method: 'original', status: 'completed' }));

    await request(app).post(`/agent/complaints/${c.id}/refund`).set(as(agent)).send({ amount: 100 }).expect(400); // once
    // Too late to switch to credit now.
    await request(app).patch(`/complaints/${c.id}/refund-method`).set(as(customer)).send({ method: 'credit' }).expect(400);
  });

  it('refunds as Evolt credit when the customer chose it', async () => {
    const c = await escalatedComplaint();
    const before = (await UserModel.findOne({ email: 'customer@demo.com' }))!.boltCredit;
    await request(app).patch(`/complaints/${c.id}/refund-method`).set(as(customer)).send({ method: 'bitcoin' }).expect(400);
    await request(app).patch(`/complaints/${c.id}/refund-method`).set(as(customer)).send({ method: 'credit' }).expect(200);
    await request(app).patch(`/complaints/${c.id}/refund-method`).set(as(agent)).send({ method: 'original' }).expect(403);

    await request(app).post(`/agent/complaints/${c.id}/refund`).set(as(agent)).send({ amount: c.order.total + 1 }).expect(400);
    await request(app).post(`/agent/complaints/${c.id}/refund`).set(as(agent)).send({ amount: 12.5 }).expect(400);
    await request(app).post(`/agent/complaints/${c.id}/refund`).set(as(agent)).send({ amount: 2000 }).expect(200);
    expect((await UserModel.findOne({ email: 'customer@demo.com' }))!.boltCredit).toBe(before + 2000);
  });

  it('resolves with a note; the thread then closes', async () => {
    const c = await escalatedComplaint();
    await say(c.id, 'Hi, sorry about this. Checking with the courier now.', agent).expect(201);
    await request(app).post(`/agent/complaints/${c.id}/resolve`).set(as(agent)).send({ note: '' }).expect(400);
    const res = await request(app)
      .post(`/agent/complaints/${c.id}/resolve`)
      .set(as(agent))
      .send({ note: 'Refund issued and the courier has been reminded about photos.' })
      .expect(200);
    expect(res.body.complaint.status).toBe('resolved');
    expect(res.body.complaint.timeline.resolved).toBeTruthy();
    expect(res.body.complaint.canRefund).toBe(false);
    await say(c.id, 'One more thing').expect(400);
    await request(app).post(`/agent/complaints/${c.id}/resolve`).set(as(agent)).send({ note: 'Again please' }).expect(400);

    const resolved = (await request(app).get('/agent/complaints?status=resolved').set(as(agent))).body.complaints;
    expect(resolved.map((q: { id: string }) => q.id)).toContain(c.id);
    const mine = (await request(app).get('/complaints').set(as(customer)).expect(200)).body.complaints;
    expect(mine.find((m: { id: string }) => m.id === c.id).status).toBe('resolved');
  });

  it('agent endpoints are agent-only; complaints are private', async () => {
    const c = await escalatedComplaint();
    await request(app).get('/agent/complaints').set(as(customer)).expect(403);
    await request(app).post(`/agent/complaints/${c.id}/resolve`).set(as(kofi)).send({ note: 'Not mine to do' }).expect(403);
    await request(app).get(`/complaints/${c.id}`).set(as(other)).expect(404);
    expect((await request(app).get('/complaints').set(as(other))).body.complaints).toEqual([]);
    const agentView = (await request(app).get(`/complaints/${c.id}`).set(as(agent)).expect(200)).body.complaint;
    expect(agentView.customer.name).toBeTruthy();
    expect(agentView.canRefund).toBe(true);
  });
});
