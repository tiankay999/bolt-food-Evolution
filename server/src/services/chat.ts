import { ChatMessageModel, CourierModel, UserModel, type OrderDoc } from '../models';
import type { Role } from '../types/domain';
import { badRequest, forbidden } from '../utils/httpError';
import { canChat, type ChatThread } from './orderRules';
import { emitToOrder } from './realtime';
import type { AuthUser } from './auth.service';

/**
 * FR-1.1 / 1.2 order chat. Messages are stored and pushed to the room order:<id>.
 * - restaurant thread: customer ↔ restaurant, until the food is ready
 * - courier thread: customer ↔ courier, from pick-up until delivered
 */

export const THREAD_TYPE: Record<ChatThread, 'order_restaurant' | 'order_courier'> = {
  restaurant: 'order_restaurant',
  courier: 'order_courier',
};

export function parseThread(raw: unknown): ChatThread {
  if (raw !== 'restaurant' && raw !== 'courier') throw badRequest('thread must be "restaurant" or "courier"');
  return raw;
}

/** Who this user is on this order, or null if they have nothing to do with it. */
export async function orderRole(order: OrderDoc, user: AuthUser): Promise<Role | null> {
  switch (user.role) {
    case 'customer':
      return String(order.customerId) === user.id ? 'customer' : null;
    case 'agent':
      return 'agent';
    case 'restaurant': {
      const staff = await UserModel.findById(user.id).select('restaurantId');
      return staff?.restaurantId && String(staff.restaurantId) === String(order.restaurantId) ? 'restaurant' : null;
    }
    case 'courier': {
      if (!order.courierId) return null;
      const courier = await CourierModel.findById(order.courierId).select('userId');
      return courier && String(courier.userId) === user.id ? 'courier' : null;
    }
  }
}

/** May this participant use this thread at all (read history)? */
export function inThread(role: Role, thread: ChatThread) {
  return role === 'customer' || role === 'agent' || role === thread;
}

export async function listMessages(order: OrderDoc, thread: ChatThread) {
  return ChatMessageModel.find({ threadType: THREAD_TYPE[thread], threadId: order._id }).sort({ createdAt: 1 }).limit(200);
}

export async function sendMessage(order: OrderDoc, thread: ChatThread, user: AuthUser, rawText: unknown) {
  const role = await orderRole(order, user);
  if (!role || !inThread(role, thread) || role === 'agent') throw forbidden('You are not part of this chat');

  const rule = canChat(order, thread);
  if (!rule.allowed) throw badRequest(rule.reason ?? 'Chat is closed');

  const text = typeof rawText === 'string' ? rawText.trim() : '';
  if (!text) throw badRequest('Message is empty');
  if (text.length > 1000) throw badRequest('Message is too long (max 1000 characters)');

  const message = await ChatMessageModel.create({
    threadType: THREAD_TYPE[thread],
    threadId: order._id,
    senderId: user.id,
    senderRole: role,
    text,
  });
  emitToOrder(order.id, 'chat:message', { thread, message: message.toJSON() });
  return message;
}
