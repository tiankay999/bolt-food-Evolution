import { Router } from 'express';
import { isValidObjectId } from 'mongoose';

import { authUser, requireAuth, requireRole } from '../middleware/auth';
import { OrderModel, UserModel } from '../models';
import { PAYMENT_LABELS, parseOrderRequest, quoteRequest } from '../services/orders';
import { generatePin, hashPin } from '../services/pin';
import { conflict, notFound, unauthorized } from '../utils/httpError';

export const ordersRouter = Router();
ordersRouter.use(requireAuth, requireRole('customer'));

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
  const minutes = (n: number) => new Date(now.getTime() + n * 60_000);
  const paymentType = request.paymentType!;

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
    eta: minutes(q.eta.maxMinutes),
    predictedReadyAt: minutes(q.eta.prepMinutes),
    pinHash: await hashPin(pin),
  });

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
  const order = await OrderModel.findOne({ _id: req.params.id, customerId: authUser(req).id }).populate(
    'restaurantId',
    'name cuisine photo branches',
  );
  if (!order) throw notFound('Order not found');
  res.json({ order });
});
