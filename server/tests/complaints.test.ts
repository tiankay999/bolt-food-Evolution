import { botReply, handoverMessage, suggestions } from '../src/services/chatbot';
import {
  canComplain,
  COMPLAINT_RULES,
  immediateEscalation,
  parseDescription,
  reachedBotLimit,
  refundableAmount,
} from '../src/services/complaints';
import { COMPLAINT_TYPES } from '../src/types/domain';

const deliveredAt = new Date('2026-12-08T12:00:00Z');
const hoursLater = (h: number) => new Date(deliveredAt.getTime() + h * 3600_000);

describe('canComplain: 24 h after delivery (FR-4.1)', () => {
  const order = { status: 'delivered' as const, deliveredAt };

  it('is open right after delivery and until exactly 24 h', () => {
    expect(canComplain(order, hoursLater(0)).allowed).toBe(true);
    expect(canComplain(order, hoursLater(23.99)).allowed).toBe(true);
    const at24 = canComplain(order, hoursLater(24));
    expect(at24.allowed).toBe(true);
    expect(at24.deadline).toEqual(hoursLater(24));
  });

  it('closes after 24 h and says why', () => {
    const r = canComplain(order, hoursLater(24.01));
    expect(r.allowed).toBe(false);
    expect(r.reason).toMatch(/24 hours after delivery/);
  });

  it('needs a delivered order', () => {
    expect(canComplain({ status: 'arriving', deliveredAt: null }, hoursLater(1)).reason).toMatch(/once the order is delivered/);
    expect(canComplain({ status: 'cancelled' }, hoursLater(1)).reason).toMatch(/cancelled/);
    expect(canComplain({ status: 'delivered', deliveredAt: null }, hoursLater(1)).allowed).toBe(false);
  });
});

describe('immediateEscalation (FR-4.5)', () => {
  it('missing order: the flag, or words that say nothing arrived', () => {
    expect(immediateEscalation({ type: 'missing_item', wholeOrderMissing: true, text: 'x' })).toBe('missing_order');
    for (const text of ['My order never arrived', "I didn't get my order", 'The food never came', 'It says delivered but not delivered']) {
      expect(immediateEscalation({ type: 'other', text })).toBe('missing_order');
    }
  });

  it('payment dispute', () => {
    for (const text of ['I was charged twice', 'MoMo deducted the money two times', 'double charged!', 'I was overcharged', 'refund never received']) {
      expect(immediateEscalation({ type: 'other', text })).toBe('payment_dispute');
    }
  });

  it('ordinary complaints stay with the bot', () => {
    for (const text of ['The fries were cold', 'They forgot my drink', 'Wrong sauce on the chicken', 'Arrived 30 minutes late']) {
      expect(immediateEscalation({ type: 'cold_food', text })).toBeNull();
    }
  });
});

describe('chatbot (FR-4.4)', () => {
  const ctx = { type: 'cold_food' as const, refundMethod: 'original' as const, paymentLabel: 'MTN MoMo •••• 0291', hasPhotos: false };

  it('answers the report, follows up, and hands over on the 3rd reply', () => {
    expect(botReply('Food was cold', { ...ctx, exchange: 1 })).toMatch(/arrived cold/);
    expect(botReply('The rice', { ...ctx, exchange: 2 })).toMatch(/flagged this to the restaurant.*MTN MoMo/);
    expect(botReply('anything', { ...ctx, exchange: 3 })).toBe(handoverMessage('bot_limit'));
    expect(reachedBotLimit(2)).toBe(false);
    expect(reachedBotLimit(COMPLAINT_RULES.botExchangesBeforeAgent)).toBe(true);
  });

  it('recognises intents', () => {
    expect(botReply('I want a refund', { ...ctx, exchange: 2, refundMethod: 'credit' })).toMatch(/Evolt credit/);
    expect(botReply('Thanks', { ...ctx, exchange: 2 })).toMatch(/welcome/);
    expect(botReply('can I send a photo', { ...ctx, exchange: 2, hasPhotos: true })).toMatch(/photos are attached/);
  });

  it('has an opening and quick replies for every type, Other included (fix #2)', () => {
    for (const type of COMPLAINT_TYPES) {
      expect(botReply('x', { ...ctx, type, exchange: 1 }).length).toBeGreaterThan(20);
      expect(suggestions(type).length).toBeGreaterThan(2);
    }
    expect(COMPLAINT_TYPES).toContain('other');
  });
});

describe('helpers', () => {
  it('refunds never exceed the order total', () => {
    expect(refundableAmount({ pricing: { total: 5000 } })).toBe(5000);
    expect(refundableAmount({ pricing: { total: 5000 }, refund: { amount: 2000 } })).toBe(3000);
    expect(refundableAmount({ pricing: { total: 5000 }, refund: { amount: 9000 } })).toBe(0);
  });

  it('description length', () => {
    expect(() => parseDescription('short')).toThrow(/at least 10/);
    expect(() => parseDescription('x'.repeat(501))).toThrow(/under 500/);
    expect(parseDescription('  The rice was cold  ')).toBe('The rice was cold');
  });
});
