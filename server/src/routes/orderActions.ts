import fs from 'fs';

import { Router, type NextFunction, type Request, type Response } from 'express';
import { isValidObjectId } from 'mongoose';

import { proofPath, proofUpload } from '../config/uploads';
import { authUser, requireAuth } from '../middleware/auth';
import { OrderModel, type OrderDoc } from '../models';
import { orderRole } from '../services/chat';
import { canEditChecklist, canMarkReady, canUploadProof, checkPin, type PinCheck } from '../services/delivery';
import {
  addEvent,
  afterDelivered,
  branchOf,
  loadRestaurant,
  markDelivered,
  markReady,
  publishEta,
  publishUpdate,
  recordPrepTime,
  setStatus,
  startDeliveryLeg,
} from '../services/lifecycle';
import { mutateOrder } from '../services/orderView';
import { courierOrderView, restaurantOrderView } from '../services/staffViews';
import type { Role } from '../types/domain';
import { badRequest, forbidden, HttpError, notFound } from '../utils/httpError';
import { asObject, onlyKeys } from '../utils/validate';

/**
 * Order actions for the courier and the restaurant (FR-3). Mounted on /orders ahead of the
 * customer-only router. Each route checks that the user is *this order's* courier or
 * restaurant; anyone unrelated to the order gets a 404.
 *
 * Courier:    POST /:id/pickup, POST /:id/verify-pin, POST /:id/proof-photo
 * Restaurant: POST /:id/accept, PATCH /:id/items/:itemId, POST /:id/ready
 * Any participant: GET /:id/proof-photo
 */
export const orderActionsRouter = Router();

async function loadAs(req: Request, role: Role) {
  if (!isValidObjectId(req.params.id)) throw notFound('Order not found');
  const order = await OrderModel.findById(req.params.id);
  if (!order) throw notFound('Order not found');
  const actual = await orderRole(order, authUser(req));
  if (!actual) throw notFound('Order not found');
  if (actual !== role) throw forbidden(`Only the order's ${role} can do this.`);
  return order;
}

/** Wraps a change in the same load → check → save retry loop as the customer routes. */
async function change(req: Request, role: Role, fn: (o: OrderDoc, now: Date) => Promise<void> | void) {
  await loadAs(req, role);
  return mutateOrder({ _id: req.params.id }, fn);
}

// ---- Courier ----

/** The courier collects the food at the restaurant. */
orderActionsRouter.post('/:id/pickup', requireAuth, async (req, res) => {
  const order = await change(req, 'courier', async (o, now) => {
    if (o.status !== 'ready') throw badRequest(o.status === 'picked_up' || o.status === 'arriving' ? 'Already picked up.' : 'The food is not ready yet.');
    startDeliveryLeg(o, branchOf(o, await loadRestaurant(o)), now);
  });
  publishUpdate(order, 'picked_up');
  publishEta(order);
  res.json({ order: await courierOrderView(order) });
});

/**
 * POST /orders/:id/verify-pin { pin } (FR-3.2). Single use: the right PIN delivers the order
 * and is erased. Wrong PINs count; after 5 the PIN locks and only a photo works.
 */
orderActionsRouter.post('/:id/verify-pin', requireAuth, async (req, res) => {
  const body = asObject(req.body);
  onlyKeys(body, ['pin']);
  let result: PinCheck = { ok: false, code: 'wrong', reason: '' };

  const order = await change(req, 'courier', async (o, now) => {
    result = await checkPin(o, body.pin);
    if (result.ok) {
      o.pinUsedAt = now;
      o.pinHash = undefined; // the PIN expires: it can never be checked again
      markDelivered(o, 'pin', now, authUser(req).id);
    } else if (result.code === 'wrong') {
      o.pinAttempts = (o.pinAttempts ?? 0) + 1; // saved even though we answer 400
      addEvent(o, 'pin_failed', now, { attempt: o.pinAttempts }, authUser(req).id);
    }
  });

  const r = result as PinCheck;
  if (!r.ok) {
    throw new HttpError(400, r.reason, `pin_${r.code}`, { attemptsLeft: r.attemptsLeft });
  }
  await afterDelivered(order);
  publishUpdate(order, 'delivered');
  res.json({ order: await courierOrderView(order) });
});

/** Checks before multer writes anything to disk. */
async function proofPreflight(req: Request, _res: Response, next: NextFunction) {
  try {
    const order = await loadAs(req, 'courier');
    const rule = canUploadProof(order);
    if (!rule.allowed) throw badRequest(rule.reason!);
    next();
  } catch (err) {
    next(err);
  }
}

/** POST /orders/:id/proof-photo (multipart, field "photo"): FR-3.3 fallback, delivers the order. */
orderActionsRouter.post('/:id/proof-photo', requireAuth, proofPreflight, proofUpload.single('photo'), async (req, res) => {
  const file = req.file;
  if (!file) throw badRequest('Attach the photo in the "photo" field.');
  try {
    const order = await mutateOrder({ _id: req.params.id }, (o, now) => {
      const rule = canUploadProof(o);
      if (!rule.allowed) throw badRequest(rule.reason!);
      o.proofPhotoFile = file.filename;
      o.proofPhotoUrl = `/orders/${o.id}/proof-photo`;
      markDelivered(o, 'photo', now, authUser(req).id);
    });
    await afterDelivered(order);
    publishUpdate(order, 'delivered');
    res.status(201).json({ order: await courierOrderView(order) });
  } catch (err) {
    fs.rm(file.path, { force: true }, () => undefined); // don't keep photos of failed deliveries
    throw err;
  }
});

/** GET /orders/:id/proof-photo: the photo, for this order's customer, courier, restaurant or an agent. */
orderActionsRouter.get('/:id/proof-photo', requireAuth, async (req, res) => {
  if (!isValidObjectId(req.params.id)) throw notFound('Order not found');
  const order = await OrderModel.findById(req.params.id);
  if (!order || !(await orderRole(order, authUser(req)))) throw notFound('Order not found');
  if (!order.proofPhotoFile) throw notFound('No proof photo for this order');
  res.setHeader('Cache-Control', 'private, max-age=3600');
  res.sendFile(proofPath(order.proofPhotoFile), (err) => {
    if (err && !res.headersSent) res.status(404).json({ error: { code: 'not_found', message: 'Photo not found' } });
  });
});

// ---- Restaurant ----

/** The kitchen accepts and starts preparing. */
orderActionsRouter.post('/:id/accept', requireAuth, async (req, res) => {
  const order = await change(req, 'restaurant', (o, now) => {
    if (o.status !== 'placed') throw badRequest(`This order is already ${o.status.replace('_', ' ')}.`);
    if (o.branchChange?.status === 'pending') throw badRequest('Waiting for the customer to answer the branch change.');
    const by = authUser(req).id;
    setStatus(o, 'accepted', now, by);
    o.acceptedAt = now;
    setStatus(o, 'preparing', now, by);
    o.kitchenHandledBy = by as never;
  });
  publishUpdate(order, 'preparing');
  res.json({ order: await restaurantOrderView(order) });
});

/** PATCH /orders/:id/items/:itemId { checked } (FR-3.4 checklist). */
orderActionsRouter.patch('/:id/items/:itemId', requireAuth, async (req, res) => {
  const body = asObject(req.body);
  onlyKeys(body, ['checked']);
  if (typeof body.checked !== 'boolean') throw badRequest('checked must be true or false');

  const order = await change(req, 'restaurant', (o) => {
    if (!canEditChecklist(o)) throw badRequest('The checklist is closed: the order is already ready.');
    const item = o.items.find((i) => String(i._id) === req.params.itemId);
    if (!item) throw notFound('Item not found on this order');
    item.checked = body.checked as boolean;
    o.kitchenHandledBy ??= authUser(req).id as never; // the simulator leaves this kitchen alone now
  });
  publishUpdate(order, 'checklist');
  res.json({ order: await restaurantOrderView(order) });
});

/** POST /orders/:id/ready: refused unless every item is ticked (FR-3.4). */
orderActionsRouter.post('/:id/ready', requireAuth, async (req, res) => {
  const order = await change(req, 'restaurant', (o, now) => {
    const rule = canMarkReady(o);
    if (!rule.allowed) throw badRequest(rule.reason!);
    markReady(o, now, authUser(req).id);
  });
  await recordPrepTime(order);
  publishUpdate(order, 'ready');
  res.json({ order: await restaurantOrderView(order) });
});
