import { Router, type Request } from 'express';
import { isValidObjectId } from 'mongoose';

import { complaintPhotoPath, complaintUpload, discardFiles } from '../config/uploads';
import { authUser, requireAuth, requireRole } from '../middleware/auth';
import { ComplaintModel, OrderModel, RestaurantModel } from '../models';
import { addMessage, chooseRefundMethod, complaintView, createComplaint } from '../services/complaintFlow';
import { COMPLAINT_TYPE_LABELS, parseDescription } from '../services/complaints';
import { COMPLAINT_TYPES, type ComplaintType } from '../types/domain';
import { badRequest, forbidden, notFound } from '../utils/httpError';
import { asObject, onlyKeys } from '../utils/validate';

/**
 * FR-4 complaints.
 *   POST  /complaints                 customer, multipart: orderId, type, description, wholeOrderMissing?, photos[] (≤ 3)
 *   GET   /complaints                 customer: my complaints
 *   GET   /complaints/:id             owner or agent: report, order, photos, thread, timeline
 *   POST  /complaints/:id/messages    owner or agent: { text } (bot replies until escalated)
 *   PATCH /complaints/:id/refund-method  owner: { method: original | credit }
 *   GET   /complaints/:id/photos/:n   owner or agent
 */
export const complaintsRouter = Router();
complaintsRouter.use(requireAuth);

/** Owner or any agent; strangers get a 404. */
async function loadComplaint(req: Request) {
  if (!isValidObjectId(req.params.id)) throw notFound('Report not found');
  const complaint = await ComplaintModel.findById(req.params.id);
  const user = authUser(req);
  if (!complaint || (user.role !== 'agent' && String(complaint.customerId) !== user.id)) throw notFound('Report not found');
  return complaint;
}
const viewerOf = (req: Request) => (authUser(req).role === 'agent' ? 'agent' : 'customer');

complaintsRouter.post('/', requireRole('customer'), complaintUpload.array('photos', 3), async (req, res) => {
  const files = (req.files as Express.Multer.File[] | undefined) ?? [];
  try {
    const body = asObject(req.body);
    onlyKeys(body, ['orderId', 'type', 'description', 'wholeOrderMissing']);
    if (!COMPLAINT_TYPES.includes(body.type as ComplaintType)) {
      throw badRequest(`type must be one of: ${COMPLAINT_TYPES.join(', ')}`);
    }
    let description: string;
    try {
      description = parseDescription(body.description);
    } catch (err) {
      throw badRequest((err as Error).message);
    }
    if (typeof body.orderId !== 'string' || !isValidObjectId(body.orderId)) throw badRequest('orderId is required');
    const order = await OrderModel.findOne({ _id: body.orderId, customerId: authUser(req).id });
    if (!order) throw notFound('Order not found');

    const complaint = await createComplaint({
      order,
      customerId: authUser(req).id,
      type: body.type as ComplaintType,
      description,
      // Multipart sends strings.
      wholeOrderMissing: body.wholeOrderMissing === true || body.wholeOrderMissing === 'true',
      photos: files.map((f) => f.filename),
    });
    res.status(201).json({ complaint: await complaintView(complaint, 'customer') });
  } catch (err) {
    discardFiles(files);
    throw err;
  }
});

complaintsRouter.get('/', requireRole('customer'), async (req, res) => {
  const complaints = await ComplaintModel.find({ customerId: authUser(req).id }).sort({ createdAt: -1 }).limit(50);
  const orders = await OrderModel.find({ _id: { $in: complaints.map((c) => c.orderId) } }).select('restaurantId');
  const restaurants = await RestaurantModel.find({ _id: { $in: orders.map((o) => o.restaurantId) } }).select('name');
  const nameOf = (orderId: unknown) => {
    const o = orders.find((x) => String(x._id) === String(orderId));
    return restaurants.find((r) => String(r._id) === String(o?.restaurantId))?.name ?? 'Order';
  };
  res.json({
    complaints: complaints.map((c) => ({
      ...c.toJSON(),
      typeLabel: COMPLAINT_TYPE_LABELS[c.type],
      restaurantName: nameOf(c.orderId),
    })),
  });
});

complaintsRouter.get('/:id', async (req, res) => {
  res.json({ complaint: await complaintView(await loadComplaint(req), viewerOf(req)) });
});

complaintsRouter.post('/:id/messages', requireRole('customer', 'agent'), async (req, res) => {
  const body = asObject(req.body);
  onlyKeys(body, ['text']);
  const complaint = await loadComplaint(req);
  await addMessage(complaint, authUser(req), body.text);
  res.status(201).json({ complaint: await complaintView(complaint, viewerOf(req)) });
});

complaintsRouter.patch('/:id/refund-method', requireRole('customer'), async (req, res) => {
  const body = asObject(req.body);
  onlyKeys(body, ['method']);
  const complaint = await loadComplaint(req);
  await chooseRefundMethod(complaint, body.method);
  res.json({ complaint: await complaintView(complaint, 'customer') });
});

complaintsRouter.get('/:id/photos/:n', async (req, res) => {
  const complaint = await loadComplaint(req);
  const n = Number(req.params.n);
  const file = Number.isInteger(n) ? complaint.photos[n] : undefined;
  if (!file) throw notFound('Photo not found');
  if (!['customer', 'agent'].includes(authUser(req).role)) throw forbidden();
  res.setHeader('Cache-Control', 'private, max-age=3600');
  res.sendFile(complaintPhotoPath(file), (err) => {
    if (err && !res.headersSent) res.status(404).json({ error: { code: 'not_found', message: 'Photo not found' } });
  });
});
