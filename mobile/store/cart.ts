import { create } from 'zustand';

import type { PaymentType, Pesewas } from '@/types/domain';

export interface CartCustomization {
  action: 'remove' | 'add';
  ingredient: string;
  /** Shown in the cart, e.g. −500 for removed peanuts. Display only. */
  priceDelta: Pesewas;
}

export interface CartLine {
  /** Local id for this line. Two lines of the same item with different customizations are separate. */
  key: string;
  menuItemId: string;
  name: string;
  quantity: number;
  customizations: CartCustomization[];
  specialInstructions: string;
  /**
   * Price per unit as last returned by the server. Display only:
   * the server re-prices everything when quoting or placing the order.
   */
  unitPrice: Pesewas;
}

interface CartState {
  restaurantId: string | null;
  restaurantName: string | null;
  lines: CartLine[];
  /** Note for the restaurant about the whole order (FR-5.4). */
  orderInstructions: string;
  /** Which of the user's saved addresses to deliver to. */
  addressIndex: number;
  paymentType: PaymentType;

  /**
   * Adds a line. Returns false (and changes nothing) if the cart holds another
   * restaurant's items; call again with `replace: true` after asking the user.
   */
  addLine: (restaurant: { id: string; name: string }, line: Omit<CartLine, 'key'>, opts?: { replace?: boolean }) => boolean;
  setQuantity: (key: string, quantity: number) => void;
  removeLine: (key: string) => void;
  setOrderInstructions: (text: string) => void;
  setAddressIndex: (i: number) => void;
  setPaymentType: (t: PaymentType) => void;
  /** Only call after an order is placed successfully, or on sign-out. Never on a failed request. */
  clear: () => void;
}

const emptyCart = {
  restaurantId: null,
  restaurantName: null,
  lines: [] as CartLine[],
  orderInstructions: '',
};

let counter = 0;
const newKey = () => `${Date.now().toString(36)}-${(counter++).toString(36)}`;

export const useCart = create<CartState>()((set, get) => ({
  ...emptyCart,
  addressIndex: 0,
  paymentType: 'momo',

  addLine: (restaurant, line, opts = {}) => {
    const state = get();
    const otherRestaurant = state.restaurantId && state.restaurantId !== restaurant.id;
    if (otherRestaurant && !opts.replace) return false;

    const base = otherRestaurant ? emptyCart : state;
    set({
      restaurantId: restaurant.id,
      restaurantName: restaurant.name,
      lines: [...base.lines, { ...line, quantity: Math.max(1, Math.floor(line.quantity)), key: newKey() }],
      orderInstructions: base.orderInstructions,
    });
    return true;
  },

  setQuantity: (key, quantity) => {
    if (quantity < 1) return get().removeLine(key);
    set((s) => ({ lines: s.lines.map((l) => (l.key === key ? { ...l, quantity: Math.floor(quantity) } : l)) }));
  },

  removeLine: (key) =>
    set((s) => {
      const lines = s.lines.filter((l) => l.key !== key);
      return lines.length ? { lines } : { ...emptyCart };
    }),

  setOrderInstructions: (orderInstructions) => set({ orderInstructions }),
  setAddressIndex: (addressIndex) => set({ addressIndex }),
  setPaymentType: (paymentType) => set({ paymentType }),

  // Keeps the chosen address and payment method; they're preferences, not cart contents.
  clear: () => set({ ...emptyCart }),
}));

/** Selectors */
export const selectItemCount = (s: CartState) => s.lines.reduce((n, l) => n + l.quantity, 0);
/** Display-only subtotal from the last server prices. The real breakdown comes from the server. */
export const selectSubtotalPreview = (s: CartState) => s.lines.reduce((n, l) => n + l.unitPrice * l.quantity, 0);
