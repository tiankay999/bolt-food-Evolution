import mongoose from 'mongoose';

import { CourierModel, OrderModel, RestaurantModel, type OrderDoc, type RestaurantDoc } from '../models';
import { sim, simMs } from '../config/sim';
import { distanceKm } from './geo';
import {
  advanceTo,
  assignCourier,
  branchOf,
  cancelWithRefund,
  computeEta,
  courierPosition,
  markReady,
  recordPrepTime,
  publishCourierLocation,
  publishEta,
  publishUpdate,
  setStatus,
  startDeliveryLeg,
} from './lifecycle';
import { branchChangeState } from './orderRules';

/**
 * Demo simulator: plays the restaurant and the courier.
 * Every tick it moves active orders along the status flow, moves the courier marker along a
 * straight line (courier → branch → customer) and pushes the ETA at least every 60 s.
 * It stops at the door: delivery needs the PIN or a proof photo (FR-3.5).
 */

/** When each order's ETA was last pushed, to meet "at least every 60 s" (FR-1.5). */
const lastEtaEmit = new Map<string, number>();

export async function tick(now = new Date()) {
  const orders = await OrderModel.find({ status: { $nin: ['delivered', 'cancelled'] } });
  const active = new Set(orders.map((o) => o.id));
  for (const id of lastEtaEmit.keys()) if (!active.has(id)) lastEtaEmit.delete(id);
  if (!orders.length) return;

  const restaurants = new Map<string, RestaurantDoc>();
  for (const r of await RestaurantModel.find({ _id: { $in: [...new Set(orders.map((o) => String(o.restaurantId)))] } })) {
    restaurants.set(String(r._id), r);
  }

  for (const order of orders) {
    const restaurant = restaurants.get(String(order.restaurantId));
    if (!restaurant) continue;
    try {
      await advance(order, restaurant, now);
    } catch (err) {
      // Someone else (a customer action, a demo control) saved this order first: try again next tick.
      if (err instanceof mongoose.Error.VersionError) continue;
      console.error(`Simulator: order ${order.id}:`, err);
    }
  }
}

async function advance(order: OrderDoc, restaurant: RestaurantDoc, now: Date) {
  const branch = branchOf(order, restaurant);
  const updates: string[] = [];
  const t = now.getTime();

  // FR-1.6: no answer within 3 minutes → cancel with full refund.
  const change = branchChangeState(order.branchChange, now);
  if (change === 'expired') {
    await cancelWithRefund(order, 'No answer to the branch change within 3 minutes.', now, 'branch_change_expired');
    await order.save();
    publishUpdate(order, 'branch_change_expired');
    return;
  }
  // While the customer decides, the kitchen waits.
  if (change === 'pending') return emitEtaIfDue(order, now);

  // Restaurant side
  if (order.status === 'placed' && t - order.createdAt.getTime() >= simMs(sim.acceptAfterMinutes)) {
    setStatus(order, 'accepted', now);
    order.acceptedAt = now;
    updates.push('accepted');
  }
  if (order.status === 'accepted' && order.acceptedAt && t - order.acceptedAt.getTime() >= simMs(sim.startPreparingAfterMinutes)) {
    setStatus(order, 'preparing', now);
    updates.push('preparing');
  }
  // Once restaurant staff start the checklist, marking ready is theirs (FR-3.4).
  if (order.status === 'preparing' && !order.kitchenHandledBy && order.predictedReadyAt && t >= order.predictedReadyAt.getTime()) {
    markReady(order, now);
    updates.push('ready');
  }

  // FR-2.2: dispatch at the planned time.
  if (!order.courierId && order.dispatchAt && t >= order.dispatchAt.getTime()) {
    if (await assignCourier(order, branch, now)) updates.push('courier_assigned');
  }

  // Courier movement
  const leg = order.tracking?.leg;
  if (leg === 'to_branch' && t >= order.tracking!.endAt.getTime()) {
    order.tracking = { leg: 'waiting', from: branch, to: branch, startAt: now, endAt: now };
  }
  if (order.tracking?.leg === 'waiting' && order.status === 'ready') {
    startDeliveryLeg(order, branch, now);
    updates.push('picked_up');
  }
  if (order.tracking?.leg === 'to_customer') {
    const pos = courierPosition(order, now)!;
    if (order.status === 'picked_up' && distanceKm(pos, order.address) <= sim.arrivingWithinKm) {
      setStatus(order, 'arriving', now);
      updates.push('arriving');
    }
    if (t >= order.tracking.endAt.getTime()) {
      advanceTo(order, 'arriving', now);
      order.tracking = { leg: 'at_door', from: order.address, to: order.address, startAt: now, endAt: now };
      updates.push('at_door');
    }
  }

  // ETA (FR-1.5)
  const eta = computeEta(order, branch, now);
  const etaChanged = !order.eta || Math.abs(eta.getTime() - order.eta.getTime()) >= 15_000;
  if (etaChanged) order.eta = eta;

  if (order.isModified()) await order.save();
  if (updates.includes('ready')) await recordPrepTime(order);

  // Courier marker
  const pos = courierPosition(order, now);
  if (pos && order.courierId && order.tracking?.leg !== 'waiting') {
    await CourierModel.updateOne({ _id: order.courierId }, { location: pos });
    publishCourierLocation(order, pos);
  }

  for (const u of updates) publishUpdate(order, u);
  emitEtaIfDue(order, now, etaChanged);
}

function emitEtaIfDue(order: OrderDoc, now: Date, force = false) {
  const last = lastEtaEmit.get(order.id) ?? 0;
  if (force || now.getTime() - last >= sim.etaEmitEverySeconds * 1000) {
    publishEta(order);
    lastEtaEmit.set(order.id, now.getTime());
  }
}

// ---- Timer ----

let timer: NodeJS.Timeout | null = null;
let running = false;

export function startSimulator() {
  if (timer || !sim.enabled) return;
  timer = setInterval(async () => {
    if (running) return; // never overlap ticks
    running = true;
    try {
      await tick();
    } catch (err) {
      console.error('Simulator tick failed:', err);
    } finally {
      running = false;
    }
  }, sim.tickMs);
  console.log(`Simulator running (speed ×${sim.speed}, tick ${sim.tickMs} ms)`);
}

export function stopSimulator() {
  if (timer) clearInterval(timer);
  timer = null;
}
