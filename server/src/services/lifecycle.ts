import { CourierModel, RestaurantModel, UserModel, type OrderDoc, type RestaurantDoc } from '../models';
import { sim, simMs } from '../config/sim';
import type { LatLng, OrderStatus } from '../types/domain';
import { badRequest } from '../utils/httpError';
import { chooseCourier, deliveryEta } from './dispatch';
import { ETA_RULES, travelMinutes } from './eta';
import { distanceKm } from './geo';
import { fullRefund, ORDER_RULES } from './orderRules';
import { courierRoom, emitToOrder, emitToRoom, restaurantRoom } from './realtime';

/**
 * Everything that moves an order forward. Used by the simulator, the demo controls and
 * the customer endpoints, so the rules and events stay identical everywhere.
 * Functions mutate the order document; the caller saves it, then calls publish*().
 */

export const STATUS_FLOW: OrderStatus[] = ['placed', 'accepted', 'preparing', 'ready', 'picked_up', 'arriving', 'delivered'];

export function addEvent(order: OrderDoc, type: string, now: Date, data?: Record<string, unknown>, byUserId?: string) {
  order.events.push({ type, at: now, data, ...(byUserId && { byUserId }) });
}

/** Sets the status and records it in order.events[]. */
export function setStatus(order: OrderDoc, status: OrderStatus, now: Date, byUserId?: string) {
  if (order.status === status) return;
  order.status = status;
  order.events.push({ type: 'status', status, at: now, ...(byUserId && { byUserId }) });
}

/** Steps through every status up to `target`, so the event history has no gaps. */
export function advanceTo(order: OrderDoc, target: OrderStatus, now: Date) {
  const from = STATUS_FLOW.indexOf(order.status as OrderStatus);
  const to = STATUS_FLOW.indexOf(target);
  for (let i = from + 1; i <= to; i++) setStatus(order, STATUS_FLOW[i], now);
}

export function branchOf(order: OrderDoc, restaurant: RestaurantDoc): LatLng & { id: string; name: string } {
  const b = restaurant.branches.find((x) => String(x._id) === String(order.branchId));
  if (!b) throw new Error(`Order ${order.id}: branch ${order.branchId} not found`);
  return { id: String(b._id), name: b.name, lat: b.lat, lng: b.lng };
}

/** The courier's position now, interpolated along the current leg. */
export function courierPosition(order: OrderDoc, now: Date): LatLng | null {
  const t = order.tracking;
  if (!t) return null;
  const span = t.endAt.getTime() - t.startAt.getTime();
  const f = span <= 0 ? 1 : Math.min(1, Math.max(0, (now.getTime() - t.startAt.getTime()) / span));
  return { lat: t.from.lat + (t.to.lat - t.from.lat) * f, lng: t.from.lng + (t.to.lng - t.from.lng) * f };
}

/** Current best delivery estimate (FR-1.5). */
export function computeEta(order: OrderDoc, branch: LatLng, now: Date): Date {
  const t = order.tracking;
  if (t?.leg === 'at_door') return now;
  const handover = simMs(ETA_RULES.handoverMinutes);
  if (t?.leg === 'to_customer') return new Date(Math.max(now.getTime(), t.endAt.getTime()) + handover);

  // Not picked up yet: food ready + courier at the branch, then the ride.
  const readyAt = order.readyAt ?? new Date(Math.max(now.getTime(), (order.predictedReadyAt ?? now).getTime()));
  let courierAtBranchAt = readyAt; // unassigned: dispatch is planned to arrive on time
  if (t?.leg === 'to_branch') courierAtBranchAt = new Date(Math.max(now.getTime(), t.endAt.getTime()));
  if (t?.leg === 'waiting') courierAtBranchAt = now;

  return deliveryEta(
    { readyAt, courierAtBranchAt, branchToCustomerKm: distanceKm(branch, order.address) },
    simMs(1),
  );
}

/** Minutes behind the promised time (0 if on time). */
export function lateMinutes(order: { eta?: Date | null; promisedEta?: Date | null }): number {
  if (!order.eta || !order.promisedEta) return 0;
  return Math.max(0, Math.round((order.eta.getTime() - order.promisedEta.getTime()) / 60_000));
}

/** FR-2.2: assign the nearest free courier and send them to the branch. Returns false if nobody is free. */
export async function assignCourier(order: OrderDoc, branch: LatLng, now: Date, preferCourierId?: string): Promise<boolean> {
  if (order.courierId) return true;
  const free = await CourierModel.find({ available: true });
  // Nearest first (chooseCourier picks the nearest; repeat to rank them).
  const pool = free.map((c) => ({ id: String(c._id), location: c.location, available: true }));
  const ranked: { id: string; minutes: number }[] = [];
  for (let pick = chooseCourier(pool, branch); pick; pick = chooseCourier(pool, branch)) {
    ranked.push({ id: pick.courier.id, minutes: pick.minutes });
    pick.courier.available = false;
  }
  // Demo controls can ask for a specific courier (the demo courier account) to go first.
  if (preferCourierId) ranked.sort((a, b) => Number(b.id === preferCourierId) - Number(a.id === preferCourierId));

  // Claim atomically so two orders can't grab the same courier.
  for (const { id, minutes } of ranked) {
    const claimed = await CourierModel.findOneAndUpdate(
      { _id: id, available: true },
      { available: false },
      { returnDocument: 'after' },
    );
    if (!claimed) continue;
    order.courierId = claimed._id;
    order.courierAssignedAt = now;
    order.tracking = {
      leg: 'to_branch',
      from: { lat: claimed.location.lat, lng: claimed.location.lng },
      to: { lat: branch.lat, lng: branch.lng },
      startAt: now,
      endAt: new Date(now.getTime() + simMs(minutes)),
    };
    addEvent(order, 'courier_assigned', now, { courierId: String(claimed._id) });
    return true;
  }
  return false;
}

export async function releaseCourier(order: OrderDoc, at?: LatLng | null) {
  if (!order.courierId) return;
  await CourierModel.updateOne({ _id: order.courierId }, { available: true, ...(at && { location: at }) });
}

/** FR-3.4 (simulated restaurant): tick every item before the food can be ready. */
export function markReady(order: OrderDoc, now: Date, byUserId?: string) {
  for (const item of order.items) item.checked = true;
  order.readyAt = now;
  advanceTo(order, 'ready', now);
  if (byUserId) order.events[order.events.length - 1].byUserId = byUserId as never;
}

/** FR-2.1: the actual prep time feeds the restaurant's prediction for the next orders. */
export async function recordPrepTime(order: OrderDoc) {
  const start = order.acceptedAt ?? order.createdAt;
  if (!order.readyAt || !start) return;
  const minutes = Math.round((order.readyAt.getTime() - start.getTime()) / simMs(1));
  if (minutes < 1 || minutes > 180) return;
  await RestaurantModel.updateOne(
    { _id: order.restaurantId },
    { $push: { prepHistoryMinutes: { $each: [minutes], $slice: -50 } } },
  );
}

/**
 * FR-3.2 / 3.3 / 3.5: the only way an order becomes delivered. The caller must already have
 * set pinUsedAt (PIN) or proofPhotoFile (photo); the Order model refuses the save otherwise.
 */
export function markDelivered(order: OrderDoc, method: 'pin' | 'photo', now: Date, byUserId?: string) {
  const proven = method === 'pin' ? !!order.pinUsedAt : !!order.proofPhotoFile;
  if (!proven) throw badRequest('Delivery needs the customer PIN or a proof photo.');
  if (!['picked_up', 'arriving'].includes(order.status)) throw badRequest('The courier does not have this order.');
  order.deliveredWith = method;
  order.deliveredAt = now;
  order.eta = now;
  advanceTo(order, 'delivered', now);
  if (byUserId) order.events[order.events.length - 1].byUserId = byUserId as never;
  addEvent(order, 'delivered_with', now, { method }, byUserId);
}

/** After a delivery is saved: free the courier at the door and count the order for loyalty (FR-6.3). */
export async function afterDelivered(order: OrderDoc) {
  if (order.courierId) {
    await CourierModel.updateOne(
      { _id: order.courierId },
      { available: true, location: { lat: order.address.lat, lng: order.address.lng }, $inc: { deliveries: 1 } },
    );
  }
  await UserModel.updateOne({ _id: order.customerId }, { $inc: { completedOrders: 1 } });
}

export function startDeliveryLeg(order: OrderDoc, branch: LatLng, now: Date) {
  const km = distanceKm(branch, order.address);
  order.pickedUpAt = now;
  advanceTo(order, 'picked_up', now);
  order.tracking = {
    leg: 'to_customer',
    from: { lat: branch.lat, lng: branch.lng },
    to: { lat: order.address.lat, lng: order.address.lng },
    startAt: now,
    endAt: new Date(now.getTime() + simMs(travelMinutes(km))),
  };
}

/** Cancels with a full refund to the original payment method and frees the courier. */
export async function cancelWithRefund(order: OrderDoc, reason: string, now: Date, eventType: string, byUserId?: string) {
  if (order.status === 'delivered' || order.status === 'cancelled') throw badRequest(`This order is already ${order.status}.`);
  if (order.branchChange?.status === 'pending') order.branchChange.status = eventType === 'branch_change_expired' ? 'expired' : 'cancelled';
  addEvent(order, eventType, now, { reason }, byUserId);
  setStatus(order, 'cancelled', now, byUserId);
  order.cancelledAt = now;
  order.cancelReason = reason;
  order.refund = fullRefund(order.pricing.total, reason, now);
  await releaseCourier(order, courierPosition(order, now));
  order.tracking = undefined;
}

export async function loadRestaurant(order: OrderDoc) {
  const r = await RestaurantModel.findById(order.restaurantId);
  if (!r) throw new Error(`Order ${order.id}: restaurant missing`);
  return r;
}

// ---- Publishing (Socket.IO room order:<id>) ----

/** Something changed: clients re-fetch the order. */
export function publishUpdate(order: OrderDoc, type: string) {
  const payload = { type, status: order.status };
  emitToOrder(order.id, 'order:update', payload);
  // Staff screens list several orders: they listen on their own room.
  emitToRoom(restaurantRoom(String(order.restaurantId)), 'order:update', { orderId: order.id, ...payload });
  if (order.courierId) emitToRoom(courierRoom(String(order.courierId)), 'order:update', { orderId: order.id, ...payload });
}

export function publishEta(order: OrderDoc) {
  emitToOrder(order.id, 'order:eta', { eta: order.eta?.toISOString(), lateMinutes: lateMinutes(order) });
}

export function publishCourierLocation(order: OrderDoc, location: LatLng) {
  emitToOrder(order.id, 'order:courier', { location });
}

export { ORDER_RULES, sim };
