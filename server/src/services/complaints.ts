import type { ComplaintType, OrderStatus } from '../types/domain';

/**
 * FR-4 complaint rules as pure functions (tested on their own).
 * - 4.1 within 24 h of delivery
 * - 4.2 five types (incl. Other, fix #2), a description, up to 3 photos
 * - 4.5 escalate to an agent after 3 chatbot exchanges, or at once for a missing order or a payment dispute
 */
export const COMPLAINT_RULES = {
  windowHours: 24,
  maxPhotos: 3,
  descriptionMin: 10,
  descriptionMax: 500,
  botExchangesBeforeAgent: 3,
} as const;

export const COMPLAINT_TYPE_LABELS: Record<ComplaintType, string> = {
  missing_item: 'Missing item',
  wrong_item: 'Wrong item',
  late_delivery: 'Late delivery',
  cold_food: 'Cold food',
  other: 'Other',
};

export type EscalationReason = 'missing_order' | 'payment_dispute' | 'bot_limit';

export const ESCALATION_LABELS: Record<EscalationReason, string> = {
  missing_order: 'Order not received',
  payment_dispute: 'Payment dispute',
  bot_limit: 'Chatbot could not resolve it in 3 replies',
};

export interface ComplaintWindow {
  allowed: boolean;
  reason?: string;
  /** Last moment a complaint can be made. */
  deadline?: Date;
}

/** FR-4.1: only for delivered orders, and only within 24 hours of delivery. */
export function canComplain(order: { status: OrderStatus; deliveredAt?: Date | null }, now: Date): ComplaintWindow {
  if (order.status !== 'delivered' || !order.deliveredAt) {
    return {
      allowed: false,
      reason:
        order.status === 'cancelled'
          ? 'This order was cancelled and refunded.'
          : 'You can report an issue once the order is delivered. Until then, chat with your courier or the restaurant.',
    };
  }
  const deadline = new Date(order.deliveredAt.getTime() + COMPLAINT_RULES.windowHours * 3600_000);
  if (now.getTime() > deadline.getTime()) {
    return { allowed: false, deadline, reason: `Issues can be reported up to ${COMPLAINT_RULES.windowHours} hours after delivery.` };
  }
  return { allowed: true, deadline };
}

const MISSING_ORDER = [
  /\bnever (arrived|came|got here|received|delivered)\b/i,
  /\b(did ?n[o']?t|have ?n[o']?t|not) (get|got|receive|received) (my|the|any) (order|food|delivery)\b/i,
  /\b(order|food|delivery) (never|did ?n[o']?t) (arrive|come)\b/i,
  /\bnot delivered\b/i,
  /\bnothing (arrived|came|was delivered)\b/i,
];
const PAYMENT_DISPUTE = [
  /\b(charged|paid|deducted|debited|billed) (me )?(twice|two times|double)\b/i,
  /\bdouble[- ]?(charged|charge|payment|deduction)\b/i,
  /\b(over ?charged|wrong amount|extra charge|unauthori[sz]ed (charge|payment))\b/i,
  /\b(momo|mobile money|card|payment).{0,30}\b(deducted|charged|taken|failed|twice|dispute)\b/i,
  /\bpayment dispute\b/i,
  /\brefund (not|never) (received|arrived|came)\b/i,
];

/** FR-4.5: complaints that skip the chatbot and go straight to a person. */
export function immediateEscalation(input: { type?: ComplaintType; wholeOrderMissing?: boolean; text: string }): EscalationReason | null {
  if (input.wholeOrderMissing) return 'missing_order';
  if (PAYMENT_DISPUTE.some((r) => r.test(input.text))) return 'payment_dispute';
  if (MISSING_ORDER.some((r) => r.test(input.text))) return 'missing_order';
  return null;
}

/** FR-4.5: after the bot's 3rd reply the conversation goes to an agent. */
export function reachedBotLimit(botExchanges: number) {
  return botExchanges >= COMPLAINT_RULES.botExchangesBeforeAgent;
}

/** Most an agent can still refund on this order (complaint refunds add up, never above the total). */
export function refundableAmount(order: { pricing: { total: number }; refund?: { amount: number } | null }) {
  return Math.max(0, order.pricing.total - (order.refund?.amount ?? 0));
}

export function parseDescription(raw: unknown): string {
  const text = typeof raw === 'string' ? raw.trim() : '';
  if (text.length < COMPLAINT_RULES.descriptionMin) {
    throw new RangeError(`Describe what happened in at least ${COMPLAINT_RULES.descriptionMin} characters.`);
  }
  if (text.length > COMPLAINT_RULES.descriptionMax) {
    throw new RangeError(`Keep the description under ${COMPLAINT_RULES.descriptionMax} characters.`);
  }
  return text;
}
