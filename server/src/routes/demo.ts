import { Router, type Request } from 'express';
import { isValidObjectId } from 'mongoose';

import { env } from '../config/env';
import { simMs } from '../config/sim';
import { authUser, requireAuth, requireRole } from '../middleware/auth';
import { CourierModel, UserModel, type OrderDoc } from '../models';
import { DEMO_COURIER_EMAIL } from '../seed/data';
import { distanceKm } from '../services/geo';
import {
  addEvent,
  advanceTo,
  assignCourier,
  branchOf,
  computeEta,
  loadRestaurant,
  markReady,
  publishCourierLocation,
  publishEta,
  publishUpdate,
  startDeliveryLeg,
} from '../services/lifecycle';
import { canStartBranchChange, ORDER_RULES, proposeBranchChange } from '../services/orderRules';
import { mutateOrder, orderView } from '../services/orderView';
import { badRequest, forbidden, notFound } from '../utils/httpError';
import { asObject, isFiniteNumber, onlyKeys } from '../utils/validate';

/**
 * Demo controls for the class demo (Customer → Profile → Demo controls).
 * Agents can drive any order. Customers only their own, and only while DEMO_MODE is on.
 * Everything goes through the same lifecycle helpers as the simulator.
 */
export const demoRouter = Router();

demoRouter.use(requireAuth, requireRole('agent', 'customer'));

function filterFor(req: Request) {
  if (!isValidObjectId(req.params.id)) throw notFound('Order not found');
  const user = authUser(req);
  if (user.role === 'agent') return { _id: req.params.id };
  if (!env.demoMode) throw forbidden('Demo controls are turned off on this server.');
  return { _id: req.params.id, customerId: user.id };
}

/** Demo dispatch goes to the demo courier account first, so the courier app shows the order. */
async function demoCourierId() {
  const user = await UserModel.findOne({ email: DEMO_COURIER_EMAIL }).select('_id');
  const courier = user && (await CourierModel.findOne({ userId: user._id }).select('_id'));
  return courier ? String(courier._id) : undefined;
}

function assertActive(order: OrderDoc) {
  if (order.status === 'delivered' || order.status === 'cancelled') throw badRequest(`This order is already ${order.status}.`);
}

/**
 * POST /demo/orders/:id/make-late { minutes?: 1–60 (default 20), pastGrace?: boolean }
 * Delays the kitchen (or the ride, once picked up) by `minutes` of real time, whatever
 * SIM_SPEED is, so the banner shows the delay the presenter asked for. With pastGrace, also moves
 * the promised time back so it is more than 10 minutes ago: free cancel (FR-1.3) unlocks.
 */
demoRouter.post('/orders/:id/make-late', async (req, res) => {
  const body = asObject(req.body ?? {});
  onlyKeys(body, ['minutes', 'pastGrace']);
  const minutes = body.minutes === undefined ? 20 : body.minutes;
  if (!isFiniteNumber(minutes) || minutes < 1 || minutes > 60) throw badRequest('minutes must be between 1 and 60');

  const order = await mutateOrder(filterFor(req), async (o, now) => {
    assertActive(o);
    const delay = minutes * 60_000;
    const shift = (d: Date) => new Date(Math.max(d.getTime(), now.getTime()) + delay);

    if (!o.readyAt) o.predictedReadyAt = shift(o.predictedReadyAt ?? now);
    else if (o.tracking?.leg === 'to_customer') o.tracking.endAt = shift(o.tracking.endAt);
    else if (o.tracking?.leg === 'to_branch') o.tracking.endAt = shift(o.tracking.endAt);
    else throw badRequest('The courier is at the door: nothing left to delay.');

    if (body.pastGrace === true) {
      const latest = new Date(now.getTime() - (ORDER_RULES.freeCancelGraceMinutes + 1) * 60_000);
      if (!o.promisedEta || o.promisedEta > latest) o.promisedEta = latest;
    }
    o.eta = computeEta(o, branchOf(o, await loadRestaurant(o)), now);
    addEvent(o, 'demo_delay', now, { minutes, pastGrace: body.pastGrace === true }, authUser(req).id);
  });
  publishUpdate(order, 'delayed');
  publishEta(order);
  res.json({ order: await orderView(order) });
});

/**
 * POST /demo/orders/:id/branch-change
 * The restaurant moves the order to its branch nearest the customer (FR-1.6); the customer
 * has 3 minutes to accept or cancel, otherwise it is cancelled with a full refund.
 */
demoRouter.post('/orders/:id/branch-change', async (req, res) => {
  const order = await mutateOrder(filterFor(req), async (o, now) => {
    const rule = canStartBranchChange(o);
    if (!rule.allowed) throw badRequest(rule.reason ?? 'The branch cannot change now');
    const restaurant = await loadRestaurant(o);
    const others = restaurant.branches.filter((b) => String(b._id) !== String(o.branchId));
    if (!others.length) throw badRequest(`${restaurant.name} has only one branch.`);
    const to = others.reduce((best, b) => (distanceKm(b, o.address) < distanceKm(best, o.address) ? b : best));

    // What the ETA would be from the new branch, with the kitchen starting over.
    const trial = { ...o.toObject(), branchId: to._id, readyAt: undefined } as unknown as OrderDoc;
    trial.predictedReadyAt = new Date(Math.max(now.getTime(), (o.predictedReadyAt ?? now).getTime()) + simMs(5));
    const newEta = computeEta(trial, { lat: to.lat, lng: to.lng }, now);

    o.branchChange = proposeBranchChange(String(o.branchId), String(to._id), newEta, now) as never;
    addEvent(o, 'branch_change_proposed', now, { toBranch: to.name }, authUser(req).id);
  });
  publishUpdate(order, 'branch_change_proposed');
  res.json({ order: await orderView(order) });
});

/** POST /demo/orders/:id/assign-courier: dispatch now instead of at the planned time. */
demoRouter.post('/orders/:id/assign-courier', async (req, res) => {
  const order = await mutateOrder(filterFor(req), async (o, now) => {
    assertActive(o);
    if (o.courierId) throw badRequest('A courier is already assigned.');
    const branch = branchOf(o, await loadRestaurant(o));
    if (!(await assignCourier(o, branch, now, await demoCourierId()))) throw badRequest('No courier is free right now. Try again in a moment.');
    o.dispatchAt = now;
    o.eta = computeEta(o, branch, now);
  });
  publishUpdate(order, 'courier_assigned');
  publishEta(order);
  res.json({ order: await orderView(order) });
});

/** POST /demo/orders/:id/arrive: skip ahead so the courier is at the customer's door. */
demoRouter.post('/orders/:id/arrive', async (req, res) => {
  const order = await mutateOrder(filterFor(req), async (o, now) => {
    assertActive(o);
    if (o.branchChange?.status === 'pending') throw badRequest('Answer the branch change first.');
    const branch = branchOf(o, await loadRestaurant(o));
    if (!o.courierId && !(await assignCourier(o, branch, now, await demoCourierId()))) throw badRequest('No courier is free right now.');
    if (!o.readyAt) markReady(o, now);
    if (!o.pickedUpAt) startDeliveryLeg(o, branch, now);
    advanceTo(o, 'arriving', now);
    o.tracking = { leg: 'at_door', from: o.address, to: o.address, startAt: now, endAt: now };
    o.eta = now;
    addEvent(o, 'demo_arrive', now, undefined, authUser(req).id);
  });
  publishUpdate(order, 'at_door');
  publishCourierLocation(order, { lat: order.address.lat, lng: order.address.lng });
  publishEta(order);
  res.json({ order: await orderView(order) });
});
