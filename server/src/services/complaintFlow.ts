import { ChatMessageModel, ComplaintModel, OrderModel, RestaurantModel, UserModel, type ComplaintDoc, type OrderDoc } from '../models';
import type { RefundMethod } from '../types/domain';
import { badRequest, notFound } from '../utils/httpError';
import { botReply, handoverMessage, suggestions } from './chatbot';
import {
  canComplain,
  COMPLAINT_RULES,
  COMPLAINT_TYPE_LABELS,
  ESCALATION_LABELS,
  immediateEscalation,
  reachedBotLimit,
  refundableAmount,
  type EscalationReason,
} from './complaints';
import { agentsRoom, complaintRoom, emitToRoom } from './realtime';

/**
 * FR-4 complaint lifecycle: received → under_review (escalated to an agent) → resolved.
 * The conversation is stored as ChatMessages with threadType "complaint".
 */

const money = (p: number) => `GH₵${(p / 100).toFixed(2)}`;

async function post(complaint: ComplaintDoc, senderRole: 'customer' | 'agent' | 'bot' | 'system', text: string, senderId?: string) {
  const message = await ChatMessageModel.create({
    threadType: 'complaint',
    threadId: complaint._id,
    senderRole,
    text,
    ...(senderId && { senderId }),
  });
  emitToRoom(complaintRoom(complaint.id), 'complaint:message', { complaintId: complaint.id, message: message.toJSON() });
  return message;
}

function publish(complaint: ComplaintDoc, type: string) {
  const payload = { complaintId: complaint.id, type, status: complaint.status };
  emitToRoom(complaintRoom(complaint.id), 'complaint:update', payload);
  if (complaint.escalated) emitToRoom(agentsRoom, 'complaint:update', payload);
}

async function escalate(complaint: ComplaintDoc, reason: EscalationReason, now: Date) {
  complaint.escalated = true;
  complaint.escalatedAt = now;
  complaint.escalationReason = reason;
  complaint.status = 'under_review';
  await complaint.save();
  await post(complaint, 'bot', handoverMessage(reason));
  publish(complaint, 'escalated');
}

async function paymentLabel(complaint: ComplaintDoc) {
  const order = await OrderModel.findById(complaint.orderId).select('paymentMethod');
  return order?.paymentMethod.label ?? 'your original payment method';
}

/** The bot answers one customer message (or the report itself) unless it must escalate. */
async function handleWithBot(complaint: ComplaintDoc, text: string, now: Date) {
  const urgent = immediateEscalation({ type: complaint.type, wholeOrderMissing: complaint.wholeOrderMissing, text });
  if (urgent) return escalate(complaint, urgent, now);

  complaint.botExchanges += 1;
  const reply = botReply(text, {
    type: complaint.type,
    exchange: complaint.botExchanges,
    refundMethod: complaint.refundMethod,
    paymentLabel: await paymentLabel(complaint),
    hasPhotos: complaint.photos.length > 0,
  });
  if (reachedBotLimit(complaint.botExchanges)) {
    complaint.botExchanges = COMPLAINT_RULES.botExchangesBeforeAgent;
    return escalate(complaint, 'bot_limit', now); // escalate() posts the handover reply
  }
  await complaint.save();
  await post(complaint, 'bot', reply);
}

export interface NewComplaint {
  order: OrderDoc;
  customerId: string;
  type: ComplaintDoc['type'];
  description: string;
  wholeOrderMissing: boolean;
  photos: string[];
}

export async function createComplaint(input: NewComplaint, now = new Date()) {
  const window = canComplain(input.order, now);
  if (!window.allowed) throw badRequest(window.reason!);
  if (input.photos.length > COMPLAINT_RULES.maxPhotos) throw badRequest(`Up to ${COMPLAINT_RULES.maxPhotos} photos.`);
  if (input.wholeOrderMissing && input.type !== 'missing_item') throw badRequest('"Whole order missing" goes with the Missing item type.');

  const open = await ComplaintModel.findOne({ orderId: input.order._id, status: { $ne: 'resolved' } }).select('_id');
  if (open) throw badRequest('You already have an open report for this order.', { complaintId: String(open._id) });

  const complaint = await ComplaintModel.create({
    orderId: input.order._id,
    customerId: input.customerId,
    type: input.type,
    description: input.description,
    wholeOrderMissing: input.wholeOrderMissing,
    photos: input.photos,
  });
  await post(complaint, 'customer', input.description, input.customerId);
  await handleWithBot(complaint, input.description, now);
  return complaint;
}

export async function addMessage(complaint: ComplaintDoc, user: { id: string; role: string }, rawText: unknown, now = new Date()) {
  const text = typeof rawText === 'string' ? rawText.trim() : '';
  if (!text) throw badRequest('Message is empty');
  if (text.length > 1000) throw badRequest('Message is too long (max 1000 characters)');
  if (complaint.status === 'resolved') throw badRequest('This report is resolved. Report a new issue if something else went wrong.');

  if (user.role === 'agent') {
    if (!complaint.escalated) throw badRequest('The chatbot is still handling this report.');
    complaint.agentId ??= user.id as never;
    await complaint.save();
    await post(complaint, 'agent', text, user.id);
    publish(complaint, 'agent_message');
    return;
  }

  await post(complaint, 'customer', text, user.id);
  if (complaint.escalated) {
    publish(complaint, 'customer_message'); // an agent has it now
    return;
  }
  await handleWithBot(complaint, text, now);
}

export async function chooseRefundMethod(complaint: ComplaintDoc, method: unknown) {
  if (method !== 'original' && method !== 'credit') throw badRequest('method must be "original" or "credit"');
  if (complaint.refundedAt) throw badRequest('The refund has already been issued.');
  if (complaint.status === 'resolved') throw badRequest('This report is resolved.');
  complaint.refundMethod = method as RefundMethod;
  await complaint.save();
  publish(complaint, 'refund_method');
}

/** FR-4.6: refund to the method the customer chose (original by default). Once per complaint. */
export async function issueRefund(complaint: ComplaintDoc, agentId: string, rawAmount: unknown, now = new Date()) {
  if (!complaint.escalated) throw badRequest('Only escalated reports can be refunded by an agent.');
  if (complaint.status === 'resolved') throw badRequest('This report is resolved.');
  if (complaint.refundedAt) throw badRequest('This report has already been refunded.');
  const order = await OrderModel.findById(complaint.orderId);
  if (!order) throw notFound('Order not found');

  const max = refundableAmount(order);
  if (!Number.isInteger(rawAmount) || (rawAmount as number) < 1) throw badRequest('amount must be a whole number of pesewas');
  const amount = rawAmount as number;
  if (amount > max) throw badRequest(`At most ${money(max)} can still be refunded on this order.`);

  const method = complaint.refundMethod;
  const reason = `Complaint: ${COMPLAINT_TYPE_LABELS[complaint.type]}`;
  order.refund = {
    amount: (order.refund?.amount ?? 0) + amount,
    method,
    status: 'completed',
    reason,
    complaintId: complaint._id,
    issuedAt: now,
  } as never;
  order.events.push({ type: 'refund_issued', at: now, data: { amount, method, complaintId: complaint.id }, byUserId: agentId as never });
  await order.save();
  if (method === 'credit') await UserModel.updateOne({ _id: complaint.customerId }, { $inc: { boltCredit: amount } });

  complaint.agentId ??= agentId as never;
  complaint.refundedAt = now;
  complaint.resolution = { note: complaint.resolution?.note ?? '', refundAmount: amount, refundMethod: method } as never;
  await complaint.save();
  await post(
    complaint,
    'system',
    method === 'credit'
      ? `Refund of ${money(amount)} added to your Evolt credit. You can use it on your next order.`
      : `Refund of ${money(amount)} sent to ${order.paymentMethod.label}. Mobile money and card refunds can take up to 24 hours to show.`,
  );
  publish(complaint, 'refunded');
}

export async function resolveComplaint(complaint: ComplaintDoc, agentId: string, rawNote: unknown, now = new Date()) {
  if (!complaint.escalated) throw badRequest('Only escalated reports are resolved by an agent.');
  if (complaint.status === 'resolved') throw badRequest('This report is already resolved.');
  const note = typeof rawNote === 'string' ? rawNote.trim() : '';
  if (note.length < 5) throw badRequest('Add a short note for the customer (at least 5 characters).');
  if (note.length > 500) throw badRequest('Keep the note under 500 characters.');

  complaint.agentId ??= agentId as never;
  complaint.status = 'resolved';
  complaint.resolvedAt = now;
  complaint.resolution = {
    note,
    refundAmount: complaint.resolution?.refundAmount ?? 0,
    refundMethod: complaint.resolution?.refundMethod ?? complaint.refundMethod,
  } as never;
  await complaint.save();
  await post(complaint, 'agent', note, agentId);
  await post(complaint, 'system', 'This report is resolved. Thanks for helping us improve.');
  publish(complaint, 'resolved');
}

/** Everything the complaint screens need: the report, the order, photos, the thread and the timeline. */
export async function complaintView(complaint: ComplaintDoc, viewer: 'customer' | 'agent') {
  const [order, messages, customer] = await Promise.all([
    OrderModel.findById(complaint.orderId),
    ChatMessageModel.find({ threadType: 'complaint', threadId: complaint._id }).sort({ createdAt: 1 }).limit(300),
    viewer === 'agent' ? UserModel.findById(complaint.customerId).select('name email') : null,
  ]);
  if (!order) throw notFound('Order not found');
  const restaurant = await RestaurantModel.findById(order.restaurantId).select('name photo');
  const open = complaint.status !== 'resolved';

  return {
    ...complaint.toJSON(),
    typeLabel: COMPLAINT_TYPE_LABELS[complaint.type],
    escalationLabel: complaint.escalationReason ? ESCALATION_LABELS[complaint.escalationReason as EscalationReason] : null,
    photoUrls: complaint.photos.map((_, i) => `/complaints/${complaint.id}/photos/${i}`),
    order: {
      id: order.id,
      restaurant: { name: restaurant?.name ?? 'Restaurant', photo: restaurant?.photo ?? '' },
      items: order.items.map((i) => ({ name: i.name, quantity: i.quantity, lineTotal: i.lineTotal })),
      total: order.pricing.total,
      deliveryFee: order.pricing.deliveryFee,
      paymentLabel: order.paymentMethod.label,
      deliveredAt: order.deliveredAt,
      deliveredWith: order.deliveredWith,
      createdAt: order.createdAt,
      refundable: refundableAmount(order),
    },
    customer: customer && { name: customer.name, email: customer.email },
    messages,
    timeline: { received: complaint.createdAt, underReview: complaint.escalatedAt ?? null, resolved: complaint.resolvedAt ?? null },
    canChangeRefundMethod: open && !complaint.refundedAt,
    canRefund: viewer === 'agent' && complaint.escalated && open && !complaint.refundedAt,
    canResolve: viewer === 'agent' && complaint.escalated && open,
    canMessage: open && (viewer === 'customer' || complaint.escalated),
    botExchangesLeft: complaint.escalated ? 0 : COMPLAINT_RULES.botExchangesBeforeAgent - complaint.botExchanges,
    suggestions: viewer === 'customer' && open && !complaint.escalated ? suggestions(complaint.type) : [],
  };
}
