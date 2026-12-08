import { attemptsLeft, canEditChecklist, canMarkReady, canUploadProof, checkPin, PIN_RULES, pinBlocked } from '../src/services/delivery';
import { hashPin } from '../src/services/pin';
import type { OrderStatus } from '../src/types/domain';

let pinHash: string;
beforeAll(async () => {
  pinHash = await hashPin('4821');
});

const order = (over: Partial<{ status: OrderStatus; pinUsedAt: Date; pinAttempts: number; pinHash: string | null }> = {}) => ({
  status: 'arriving' as OrderStatus,
  pinHash,
  pinAttempts: 0,
  ...over,
});

describe('checkPin (FR-3.2)', () => {
  it('accepts the right PIN while the courier has the food', async () => {
    expect(await checkPin(order(), '4821')).toEqual({ ok: true });
    expect(await checkPin(order({ status: 'picked_up' }), '4821')).toEqual({ ok: true });
  });

  it('counts down the tries on a wrong PIN', async () => {
    const r = await checkPin(order({ pinAttempts: 2 }), '0000');
    expect(r).toEqual(expect.objectContaining({ ok: false, code: 'wrong', attemptsLeft: 2 }));
    const last = await checkPin(order({ pinAttempts: PIN_RULES.maxAttempts - 1 }), '0000');
    expect(last.ok === false && last.reason).toMatch(/locked/);
  });

  it('locks after 5 wrong tries, even for the right PIN', async () => {
    const r = await checkPin(order({ pinAttempts: 5 }), '4821');
    expect(r).toEqual(expect.objectContaining({ ok: false, code: 'locked' }));
    expect(attemptsLeft(order({ pinAttempts: 9 }))).toBe(0);
  });

  it('is single use: once used it is refused', async () => {
    expect(await checkPin(order({ pinUsedAt: new Date() }), '4821')).toEqual(expect.objectContaining({ ok: false, code: 'used' }));
    expect(await checkPin(order({ status: 'delivered' }), '4821')).toEqual(expect.objectContaining({ code: 'used' }));
    expect(await checkPin(order({ pinHash: null }), '4821')).toEqual(expect.objectContaining({ code: 'locked' }));
  });

  it('only after pick-up', async () => {
    for (const status of ['placed', 'preparing', 'ready', 'cancelled'] as const) {
      expect(pinBlocked(order({ status }))?.code).toBe('not_ready');
    }
  });

  it('rejects anything that is not 4 digits without using a try', async () => {
    for (const pin of ['482', '48211', 'abcd', 4821, undefined]) {
      expect(await checkPin(order(), pin)).toEqual(expect.objectContaining({ ok: false, code: 'format' }));
    }
  });
});

describe('canUploadProof (FR-3.3)', () => {
  it('only while the courier has the food', () => {
    expect(canUploadProof({ status: 'arriving' }).allowed).toBe(true);
    expect(canUploadProof({ status: 'picked_up' }).allowed).toBe(true);
    expect(canUploadProof({ status: 'ready' }).allowed).toBe(false);
    expect(canUploadProof({ status: 'delivered' }).reason).toMatch(/already delivered/);
  });
});

describe('canMarkReady (FR-3.4)', () => {
  const items = (...checked: boolean[]) => checked.map((c) => ({ checked: c }));

  it('needs every item ticked', () => {
    expect(canMarkReady({ status: 'preparing', items: items(true, true) })).toEqual({ allowed: true });
    const r = canMarkReady({ status: 'preparing', items: items(true, false, false) });
    expect(r.allowed).toBe(false);
    expect(r.reason).toMatch(/2 still unchecked/);
  });

  it('only while accepted or preparing', () => {
    expect(canMarkReady({ status: 'placed', items: items(true) }).reason).toMatch(/Accept/);
    expect(canMarkReady({ status: 'ready', items: items(true) }).reason).toMatch(/already ready/);
    expect(canMarkReady({ status: 'accepted', items: items(true) }).allowed).toBe(true);
  });

  it('checklist closes once ready', () => {
    expect(canEditChecklist({ status: 'preparing' })).toBe(true);
    expect(canEditChecklist({ status: 'ready' })).toBe(false);
  });
});
