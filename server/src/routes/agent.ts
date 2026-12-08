import { Router, type Request } from 'express';
import { isValidObjectId } from 'mongoose';

import { authUser, requireAuth, requireRole } from '../middleware/auth';
import { ComplaintModel, OrderModel, RestaurantModel, UserModel } from '../models';
import { complaintView, issueRefund, resolveComplaint } from '../services/complaintFlow';
import { COMPLAINT_TYPE_LABELS, ESCALATION_LABELS, type EscalationReason } from '../services/complaints';
import { badRequest, notFound } from '../utils/httpError';
import { asObject, onlyKeys } from '../utils/validate';

/**
 * Support agents (FR-4.5 / 4.6).
 *   GET  /agent/complaints?status=open|resolved   escalated queue (oldest first) or recently resolved
 *   POST /agent/complaints/:id/refund   { amount }  pesewas, to the customer's chosen method
 *   POST /agent/complaints/:id/resolve  { note }
 * Agents read a complaint with GET /complaints/:id and reply with POST /complaints/:id/messages.
 */
export const agentRouter = Router();
agentRouter.use(requireAuth, requireRole('agent'));

agentRouter.get('/complaints', async (req, res) => {
  const status = req.query.status === 'resolved' ? 'resolved' : 'open';
  const complaints =
    status === 'open'
      ? await ComplaintModel.find({ escalated: true, status: { $ne: 'resolved' } }).sort({ escalatedAt: 1 }).limit(100)
      : await ComplaintModel.find({ escalated: true, status: 'resolved' }).sort({ resolvedAt: -1 }).limit(50);

  const [orders, customers] = await Promise.all([
    OrderModel.find({ _id: { $in: complaints.map((c) => c.orderId) } }).select('restaurantId pricing.total paymentMethod'),
    UserModel.find({ _id: { $in: complaints.map((c) => c.customerId) } }).select('name'),
  ]);
  const restaurants = await RestaurantModel.find({ _id: { $in: orders.map((o) => o.restaurantId) } }).select('name');

  res.json({
    complaints: complaints.map((c) => {
      const order = orders.find((o) => String(o._id) === String(c.orderId));
      return {
        id: c.id,
        type: c.type,
        typeLabel: COMPLAINT_TYPE_LABELS[c.type],
        status: c.status,
        description: c.description,
        photoCount: c.photos.length,
        escalatedAt: c.escalatedAt,
        escalationReason: c.escalationReason,
        escalationLabel: c.escalationReason ? ESCALATION_LABELS[c.escalationReason as EscalationReason] : null,
        urgent: c.escalationReason === 'missing_order' || c.escalationReason === 'payment_dispute',
        refundMethod: c.refundMethod,
        refunded: !!c.refundedAt,
        resolvedAt: c.resolvedAt,
        customerName: customers.find((u) => String(u._id) === String(c.customerId))?.name ?? 'Customer',
        restaurantName: restaurants.find((r) => String(r._id) === String(order?.restaurantId))?.name ?? 'Restaurant',
        orderTotal: order?.pricing.total ?? 0,
      };
    }),
  });
});

async function load(req: Request) {
  if (!isValidObjectId(req.params.id)) throw notFound('Report not found');
  const c = await ComplaintModel.findById(req.params.id);
  if (!c) throw notFound('Report not found');
  return c;
}

agentRouter.post('/complaints/:id/refund', async (req, res) => {
  const body = asObject(req.body);
  onlyKeys(body, ['amount']);
  if (body.amount === undefined) throw badRequest('amount is required (pesewas)');
  const complaint = await load(req);
  await issueRefund(complaint, authUser(req).id, body.amount);
  res.json({ complaint: await complaintView(complaint, 'agent') });
});

agentRouter.post('/complaints/:id/resolve', async (req, res) => {
  const body = asObject(req.body);
  onlyKeys(body, ['note']);
  const complaint = await load(req);
  await resolveComplaint(complaint, authUser(req).id, body.note);
  res.json({ complaint: await complaintView(complaint, 'agent') });
});
