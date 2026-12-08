import { Router, type Request } from 'express';
import { isValidObjectId } from 'mongoose';

import { authUser, requireAuth, requireRole } from '../middleware/auth';
import { simMs } from '../config/sim';
import { CourierModel, OrderModel, RestaurantModel, UserModel } from '../models';
import { chooseCourier, deliveryEta, planDispatch } from '../services/dispatch';
import { travelMinutes } from '../services/eta';
import { distanceKm } from '../services/geo';
import {
  addEvent,
  branchOf,
  cancelWithRefund,
  computeEta,
  courierPosition,
  loadRestaurant,
  publishEta,
  publishUpdate,
} from '../services/lifecycle';
import { branchChangeState, canCancelFree, canChangeAddress } from '../services/orderRules';
import { mutateOrder, orderView } from '../services/orderView';
import { PAYMENT_LABELS, parseOrderRequest, quoteRequest } from '../services/orders';
import { generatePin, hashPin } from '../services/pin';
import { emitToOrder } from '../services/realtime';
import { badRequest, conflict, notFound, unauthorized } from '../utils/httpError';
import { asObject, isFiniteNumber, onlyKeys, parseAddress } from '../utils/validate';

export const ordersRouter = Router();
ordersRouter.use(requireAuth, requireRole('customer'));

async function branchCoords(restaurantId: string, branchId: string) {
  const r = await RestaurantModel.findById(restaurantId);
  const b = r?.branches.find((x) => String(x._id) === branchId);
  return b ? { lat: b.lat, lng: b.lng } : {};
}

async function loadCustomer(id: string) {
  const user = await UserModel.findById(id);
  if (!user) throw unauthorized('Account no longer exists');
  return user;
}

/** POST /orders/quote: itemized breakdown for the Review order screen (FR-6.1 – 6.3). Nothing is saved. */
ordersRouter.post('/quote', async (req, res) => {
  const request = parseOrderRequest(req.body, { forOrder: false });
  const user = await loadCustomer(authUser(req).id);
  res.json({ quote: await quoteRequest(request, user) });
});

/**
 * POST /orders: places the order. The price is recomputed here, never taken from the app.
 * Returns the 4-digit delivery PIN once; only its hash is stored (FR-3.1, NFR-S4).
 */
ordersRouter.post('/', async (req, res) => {
  const request = parseOrderRequest(req.body, { forOrder: true });
  const user = await loadCustomer(authUser(req).id);
  const q = await quoteRequest(request, user);

  if (request.expectedTotal !== undefined && request.expectedTotal !== q.pricing.total) {
    throw conflict('Prices changed since you opened this page. Please review the new total.');
  }

  const pin = generatePin();
  const now = new Date();
  const paymentType = request.paymentType!;

  // FR-2.1 / 2.2: plan when to send a courier, using the nearest free courier as the estimate.
  const branch = { lat: 0, lng: 0, ...(await branchCoords(q.restaurant.id, q.branch.id)) };
  const couriers = await CourierModel.find({ available: true });
  const nearest = chooseCourier(
    couriers.map((c) => ({ id: String(c._id), location: c.location, available: c.available })),
    branch,
  );
  const plan = planDispatch(
    { placedAt: now, prepMinutes: q.eta.prepMinutes, travelToBranchMinutes: nearest?.minutes ?? 10 },
    simMs(1),
  );
  const eta = deliveryEta(
    { readyAt: plan.readyAt, courierAtBranchAt: plan.courierArrivesAt, branchToCustomerKm: q.branch.distanceKm },
    simMs(1),
  );
  // The promise is the top of the range the customer saw ("36–46 min" → 46). Late = past that.
  const promisedEta = new Date(Math.max(eta.getTime(), now.getTime() + simMs(q.eta.maxMinutes)));

  const order = await OrderModel.create({
    customerId: user._id,
    restaurantId: q.restaurant.id,
    branchId: q.branch.id,
    items: q.lines.map((l) => ({
      menuItemId: l.menuItemId,
      name: l.name,
      quantity: l.quantity,
      basePrice: l.basePrice,
      customizations: l.customizations,
      unitPrice: l.unitPrice,
      lineTotal: l.lineTotal,
      allergens: l.allergens,
      specialInstructions: l.specialInstructions,
    })),
    specialInstructions: request.specialInstructions,
    customerAllergies: user.allergies,
    pricing: {
      foodTotal: q.pricing.foodTotal,
      deliveryFee: q.pricing.deliveryFee,
      serviceFee: q.pricing.serviceFee,
      vatAndLevies: q.pricing.vatAndLevies,
      discounts: q.pricing.discounts,
      discountTotal: q.pricing.discountTotal,
      total: q.pricing.total,
    },
    paymentMethod: { type: paymentType, label: PAYMENT_LABELS[paymentType] },
    status: 'placed',
    events: [{ type: 'status', status: 'placed', at: now, byUserId: user._id }],
    address: request.address,
    originalAddress: request.address,
    eta,
    promisedEta,
    predictedReadyAt: plan.readyAt,
    dispatchAt: plan.dispatchAt,
    pinHash: await hashPin(pin),
  });

  publishUpdate(order, 'placed'); // the restaurant's queue
  res.status(201).json({ order, pin });
});

/** GET /orders: the customer's own orders, newest first. */
ordersRouter.get('/', async (req, res) => {
  const orders = await OrderModel.find({ customerId: authUser(req).id })
    .sort({ createdAt: -1 })
    .limit(50)
    .populate('restaurantId', 'name cuisine photo');
  res.json({ orders });
});

/** GET /orders/:id: one of the customer's own orders. Someone else's order is a 404, not a 403. */
ordersRouter.get('/:id', async (req, res) => {
  if (!isValidObjectId(req.params.id)) throw notFound('Order not found');
  const order = await OrderModel.findOne({ _id: req.params.id, customerId: authUser(req).id });
  if (!order) throw notFound('Order not found');
  res.json({ order: await orderView(order) });
});

/** Only the customer's own order; anything else is a 404. */
function own(req: Request) {
  if (!isValidObjectId(req.params.id)) throw notFound('Order not found');
  return { _id: req.params.id, customerId: authUser(req).id };
}

/** POST /orders/:id/cancel: free cancel (FR-1.3), full refund to the original payment method. */
ordersRouter.post('/:id/cancel', async (req, res) => {
  const order = await mutateOrder(own(req), async (o, now) => {
    const rule = canCancelFree(o, now);
    if (!rule.allowed) throw badRequest(rule.reason ?? 'This order cannot be cancelled for free right now');
    await cancelWithRefund(o, 'Cancelled by customer: order running late', now, 'cancelled_by_customer', authUser(req).id);
  });
  publishUpdate(order, 'cancelled');
  res.json({ order: await orderView(order) });
});

/** PATCH /orders/:id/address: change delivery address while the courier is > 1 km away (FR-1.4). */
ordersRouter.patch('/:id/address', async (req, res) => {
  const body = asObject(req.body);
  onlyKeys(body, ['address']);
  const address = parseAddress(body.address);

  const order = await mutateOrder(own(req), async (o, now) => {
    const rule = canChangeAddress(o, o.courierId ? courierPosition(o, now) : null);
    if (!rule.allowed) throw badRequest(rule.reason ?? 'The address can no longer change');
    o.address = { ...address, landmark: address.landmark ?? '' };
    // A courier already riding to the old address is redirected from where they are now.
    if (o.tracking?.leg === 'to_customer') {
      const from = courierPosition(o, now)!;
      o.tracking = {
        leg: 'to_customer',
        from,
        to: { lat: address.lat, lng: address.lng },
        startAt: now,
        endAt: new Date(now.getTime() + simMs(travelMinutes(distanceKm(from, address)))),
      };
    }
    o.eta = computeEta(o, branchOf(o, await loadRestaurant(o)), now);
    addEvent(o, 'address_changed', now, { label: address.label }, authUser(req).id);
  });
  publishUpdate(order, 'address_changed');
  publishEta(order);
  res.json({ order: await orderView(order) });
});

/** POST /orders/:id/branch-decision { decision: 'accept' | 'cancel' } (FR-1.6). */
ordersRouter.post('/:id/branch-decision', async (req, res) => {
  const body = asObject(req.body);
  onlyKeys(body, ['decision']);
  if (body.decision !== 'accept' && body.decision !== 'cancel') throw badRequest('decision must be "accept" or "cancel"');

  const order = await mutateOrder(own(req), async (o, now) => {
    const state = branchChangeState(o.branchChange, now);
    if (state === 'none') throw badRequest('There is no branch change waiting for an answer.');
    if (state === 'expired') throw badRequest('Time ran out: the order was cancelled with a full refund.');
    const change = o.branchChange!;

    if (body.decision === 'cancel') {
      await cancelWithRefund(o, 'Customer declined the branch change.', now, 'branch_change_declined', authUser(req).id);
      return;
    }

    change.status = 'accepted';
    o.branchId = change.toBranchId;
    // The new kitchen starts over: same 5-minute restart the offered ETA was based on (fix #5).
    o.readyAt = undefined;
    o.predictedReadyAt = new Date(Math.max(now.getTime(), (o.predictedReadyAt ?? now).getTime()) + simMs(5));
    const restaurant = await loadRestaurant(o);
    const branch = branchOf(o, restaurant);
    // A courier already heading to the old branch turns around towards the new one.
    if (o.tracking?.leg === 'to_branch' || o.tracking?.leg === 'waiting') {
      const from = courierPosition(o, now)!;
      o.tracking = {
        leg: 'to_branch',
        from,
        to: { lat: branch.lat, lng: branch.lng },
        startAt: now,
        endAt: new Date(now.getTime() + simMs(travelMinutes(distanceKm(from, branch)))),
      };
    }
    o.eta = computeEta(o, branch, now);
    addEvent(o, 'branch_change_accepted', now, { branch: branch.name }, authUser(req).id);
  });
  publishUpdate(order, body.decision === 'accept' ? 'branch_change_accepted' : 'cancelled');
  publishEta(order);
  res.json({ order: await orderView(order) });
});

/**
 * PUT /orders/:id/live-location { lat, lng } or { share: false } (FR-2.4).
 * The customer's GPS for the final leg; the courier sees it on the order room.
 */
ordersRouter.put('/:id/live-location', async (req, res) => {
  const body = asObject(req.body);
  const stop = body.share === false;
  if (!stop) {
    onlyKeys(body, ['lat', 'lng']);
    if (!isFiniteNumber(body.lat) || Math.abs(body.lat) > 90 || !isFiniteNumber(body.lng) || Math.abs(body.lng) > 180) {
      throw badRequest('lat and lng must be valid coordinates');
    }
  }
  const order = await mutateOrder(own(req), (o) => {
    if (!['picked_up', 'arriving'].includes(o.status)) {
      throw badRequest('Live location can be shared once your courier has picked up the food.');
    }
    o.shareLiveLocation = !stop;
    o.customerLocation = stop ? undefined : { lat: body.lat as number, lng: body.lng as number };
  });
  emitToOrder(order.id, 'order:customer-location', { location: order.customerLocation ?? null });
  res.json({ sharing: order.shareLiveLocation });
});
