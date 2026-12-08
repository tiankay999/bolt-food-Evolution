import http from 'http';
import type { AddressInfo } from 'net';
import type { Server } from 'socket.io';
import { io as connect, type Socket } from 'socket.io-client';
import request from 'supertest';

import { createApp } from '../src/app';
import { seedDatabase } from '../src/seed/seed';
import { attachRealtime } from '../src/services/realtime';
import { createSocketServer } from '../src/sockets';
import { connectTestDb, disconnectTestDb } from './helpers/db';
import { as, login, placeOrder } from './helpers/orders';

const app = createApp();
const server = http.createServer(app);
let io: Server;
let url: string;
let customer: string;
let other: string;
const sockets: Socket[] = [];

beforeAll(async () => {
  await connectTestDb('sockets-test');
  await seedDatabase();
  io = createSocketServer(server);
  await new Promise<void>((resolve) => server.listen(0, resolve));
  url = `http://localhost:${(server.address() as AddressInfo).port}`;
  customer = await login(app, 'customer@demo.com');
  other = (await request(app).post('/auth/register').send({ name: 'Other One', email: 'other@demo.com', password: 'secret123' }))
    .body.token;
});

afterAll(async () => {
  for (const s of sockets) s.disconnect();
  attachRealtime(null);
  await new Promise((resolve) => io.close(resolve));
  await disconnectTestDb();
});

function open(token?: string) {
  const s = connect(url, { auth: token ? { token } : {}, transports: ['websocket'], reconnection: false });
  sockets.push(s);
  return s;
}

const connected = (s: Socket) =>
  new Promise<void>((resolve, reject) => {
    s.once('connect', () => resolve());
    s.once('connect_error', reject);
  });

const emit = <T>(s: Socket, event: string, ...args: unknown[]) =>
  new Promise<T>((resolve) => s.emit(event, ...args, (res: T) => resolve(res)));

const next = <T>(s: Socket, event: string) => new Promise<T>((resolve) => s.once(event, resolve));

describe('Socket.IO', () => {
  it('rejects connections without a valid JWT', async () => {
    await expect(connected(open())).rejects.toThrow('unauthorized');
    await expect(connected(open('not-a-token'))).rejects.toThrow('unauthorized');
  });

  it("joins order:<id> only for the user's own orders", async () => {
    const { order } = await placeOrder(app, customer);
    const mine = open(customer);
    const theirs = open(other);
    await Promise.all([connected(mine), connected(theirs)]);

    expect(await emit(mine, 'order:join', order.id)).toEqual({ ok: true });
    expect(await emit(theirs, 'order:join', order.id)).toEqual({ error: 'Order not found' });
    expect(await emit(mine, 'order:join', 'garbage')).toEqual({ error: 'Order not found' });
  });

  it('pushes order updates, ETA and chat to the room', async () => {
    const { order } = await placeOrder(app, customer);
    const s = open(customer);
    await connected(s);
    await emit(s, 'order:join', order.id);

    const update = next<{ orderId: string; type: string }>(s, 'order:update');
    const eta = next<{ eta: string; lateMinutes: number }>(s, 'order:eta');
    await request(app).post(`/demo/orders/${order.id}/make-late`).set(as(customer)).send({ minutes: 10 }).expect(200);
    expect(await update).toEqual(expect.objectContaining({ orderId: order.id, type: 'delayed' }));
    expect((await eta).lateMinutes).toBeGreaterThanOrEqual(0);

    // Chat over the socket: stored, acknowledged, and broadcast.
    const pushed = next<{ thread: string; message: { text: string } }>(s, 'chat:message');
    const ack = await emit<{ ok?: boolean; error?: string }>(s, 'chat:send', { orderId: order.id, thread: 'restaurant', text: 'Hello' });
    expect(ack.ok).toBe(true);
    expect((await pushed).message.text).toBe('Hello');
    const history = await request(app).get(`/orders/${order.id}/chat/restaurant`).set(as(customer)).expect(200);
    expect(history.body.messages).toHaveLength(1);

    // Chat rules apply on the socket too.
    expect(await emit(s, 'chat:send', { orderId: order.id, thread: 'courier', text: 'Hi' })).toEqual({
      error: 'Courier chat opens when your courier picks up the food.',
    });
  });

  it('shares the customer live location for the final leg (FR-2.4)', async () => {
    const { order } = await placeOrder(app, customer);
    const live = (body: object) => request(app).put(`/orders/${order.id}/live-location`).set(as(customer)).send(body);
    await live({ lat: 5.65, lng: -0.18 }).expect(400); // not picked up yet

    await request(app).post(`/demo/orders/${order.id}/arrive`).set(as(customer)).expect(200);
    const s = open(customer);
    await connected(s);
    await emit(s, 'order:join', order.id);

    const pushed = next<{ location: { lat: number } | null }>(s, 'order:customer-location');
    expect((await live({ lat: 5.65, lng: -0.18 }).expect(200)).body).toEqual({ sharing: true });
    expect((await pushed).location!.lat).toBe(5.65);
    await live({ lat: 500, lng: 0 }).expect(400);
    expect((await live({ share: false }).expect(200)).body).toEqual({ sharing: false });
  });
});
