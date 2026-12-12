import type { ComplaintType, RefundMethod } from '../types/domain';
import { COMPLAINT_RULES, type EscalationReason } from './complaints';

/**
 * FR-4.4: rule-based first-line support. No AI: keyword intents plus one scripted follow-up
 * per complaint type. Exchange 1 answers the report itself; the 3rd reply hands over to an agent.
 */

interface BotContext {
  type: ComplaintType;
  /** Customer ↔ bot exchanges *including* the one being answered. */
  exchange: number;
  refundMethod: RefundMethod;
  paymentLabel: string;
  hasPhotos: boolean;
}

const OPENING: Record<ComplaintType, string> = {
  missing_item:
    "I'm sorry something was missing from your order. Which item didn't arrive? If it was more than one, list them all.",
  wrong_item: "Sorry you got the wrong item. What did you receive instead, and what had you ordered?",
  late_delivery: "Sorry your order was late. Roughly how late did it arrive, and was the food still OK?",
  cold_food: "Sorry your food arrived cold. Which items were cold, and how long after delivery did you open them?",
  other: "Thanks for letting us know. Tell me a bit more about what went wrong so I can help.",
};

const FOLLOW_UP: Record<ComplaintType, string> = {
  missing_item: 'Thanks. I can see what you ordered and have noted the missing item for the restaurant.',
  wrong_item: "Thanks. I've noted the mix-up so the restaurant can check its packing.",
  late_delivery: "Thanks. I've noted the delay against the courier and the restaurant times for this order.",
  cold_food: "Thanks. I've flagged this to the restaurant so they can check their packaging.",
  other: "Thanks, that helps. I've added it to your report.",
};

const refundLine = (c: BotContext) =>
  `If we confirm the problem, the refund goes to ${c.refundMethod === 'credit' ? 'your Evolt credit' : c.paymentLabel}. You can change that on this screen.`;

const INTENTS: { test: RegExp; reply: (c: BotContext) => string }[] = [
  { test: /\b(refund|money back|reimburse|compensat)/i, reply: refundLine },
  {
    test: /\b(photo|picture|pic|image)\b/i,
    reply: (c) =>
      c.hasPhotos
        ? 'Thanks, your photos are attached to this report and the team can see them.'
        : 'Photos really help. If you report again you can attach up to 3; for now, describe what you see.',
  },
  { test: /\b(allerg|reaction|sick|ill)\b/i, reply: () => 'If you feel unwell after eating, please contact a doctor first. I will flag this as urgent for the team.' },
  { test: /\b(agent|human|person|someone real|manager)\b/i, reply: () => "I'll bring in a support agent if we can't sort it out here. Just a couple more details first." },
  { test: /^(ok|okay|thanks|thank you|alright|fine)[.! ]*$/i, reply: () => "You're welcome. Is there anything else about this order I should add?" },
];

/** The bot's answer for this exchange. On the last allowed exchange it announces the handover. */
export function botReply(text: string, c: BotContext): string {
  if (c.exchange >= COMPLAINT_RULES.botExchangesBeforeAgent) {
    return handoverMessage('bot_limit');
  }
  if (c.exchange === 1) return OPENING[c.type];
  const intent = INTENTS.find((i) => i.test.test(text.trim()));
  if (intent) return intent.reply(c);
  return `${FOLLOW_UP[c.type]} ${refundLine(c)}`;
}

export function handoverMessage(reason: EscalationReason): string {
  switch (reason) {
    case 'missing_order':
      return "I'm sorry you didn't get your order. A missing order goes straight to our support team: an agent is reviewing it now and will reply here.";
    case 'payment_dispute':
      return 'Payment questions go straight to our support team. An agent is reviewing your payment now and will reply here.';
    case 'bot_limit':
      return "I've passed this to a support agent so a person can sort it out. They have your full report and will reply here, usually within 15 minutes.";
  }
}

/** Quick replies shown under the thread while the bot is handling it. */
export function suggestions(type: ComplaintType): string[] {
  const common = ['I want a refund', 'Thanks'];
  switch (type) {
    case 'missing_item':
      return ['One item was missing', 'Several items were missing', ...common];
    case 'wrong_item':
      return ['I got someone else’s order', 'One item was wrong', ...common];
    case 'late_delivery':
      return ['About 20 minutes late', 'Over an hour late', ...common];
    case 'cold_food':
      return ['Everything was cold', 'Only the drinks were warm', ...common];
    case 'other':
      return ['The packaging was damaged', 'The courier was rude', ...common];
  }
}
