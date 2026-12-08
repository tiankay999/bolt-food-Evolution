import { Router } from 'express';
import { isValidObjectId } from 'mongoose';

import { authUser, requireAuth } from '../middleware/auth';
import { OrderModel } from '../models';
import { inThread, listMessages, orderRole, parseThread, sendMessage } from '../services/chat';
import { canChat } from '../services/orderRules';
import { asObject, onlyKeys } from '../utils/validate';
import { forbidden, notFound } from '../utils/httpError';
import type { Request } from 'express';

/**
 * Order chat (FR-1.1 / 1.2), for every participant role: customer, restaurant staff, courier,
 * agent (read only). Mounted on /orders ahead of the customer-only orders router.
 *   GET  /orders/:id/chat/:thread  history + whether sending is open
 *   POST /orders/:id/chat/:thread  { text }
 * thread = restaurant | courier. Sending also works over the socket ("chat:send").
 */
export const chatRouter = Router();

chatRouter.use('/:id/chat', requireAuth);

async function loadForThread(req: Request) {
  const thread = parseThread(req.params.thread);
  if (!isValidObjectId(req.params.id)) throw notFound('Order not found');
  const order = await OrderModel.findById(req.params.id);
  if (!order) throw notFound('Order not found');
  const role = await orderRole(order, authUser(req));
  // Strangers get a 404, so order ids can't be probed.
  if (!role) throw notFound('Order not found');
  if (!inThread(role, thread)) throw forbidden('You are not part of this chat');
  return { order, thread, role };
}

chatRouter.get('/:id/chat/:thread', async (req, res) => {
  const { order, thread, role } = await loadForThread(req);
  const messages = await listMessages(order, thread);
  const rule = canChat(order, thread);
  res.json({
    thread,
    messages,
    canSend: rule.allowed && role !== 'agent',
    reason: role === 'agent' ? 'Agents can read order chats but not send in them.' : rule.reason,
  });
});

chatRouter.post('/:id/chat/:thread', async (req, res) => {
  const { order, thread } = await loadForThread(req);
  const body = asObject(req.body);
  onlyKeys(body, ['text']);
  const message = await sendMessage(order, thread, authUser(req), body.text);
  res.status(201).json({ message });
});
