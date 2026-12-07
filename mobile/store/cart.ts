import { create } from 'zustand';

import type { CustomizationAction, Pesewas } from '@/types/domain';

export interface CartCustomization {
  action: CustomizationAction;
  ingredient: string;
  substituteWith?: string;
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
   * Price per unit as last shown by the server. Display only:
   * the server re-prices everything when quoting or placing the order.
   */
  unitPrice: Pesewas;
}

interface CartState {
  restaurantId: string | null;
  restaurantName: string | null;
  branchId: string | null;
  lines: CartLine[];
  orderInstructions: string;

  /**
   * Adds a line. Returns false (and changes nothing) if the cart holds another
   * restaurant's items; call again with `replace: true` after asking the user.
   */
  addLine: (
    restaurant: { id: string; name: string; branchId: string },
    line: Omit<CartLine, 'key'>,
    opts?: { replace?: boolean },
  ) => boolean;
  updateLine: (key: string, patch: Partial<Omit<CartLine, 'key' | 'menuItemId'>>) => void;
  setQuantity: (key: string, quantity: number) => void;
  removeLine: (key: string) => void;
  setOrderInstructions: (text: string) => void;
  /** Only call after an order is placed successfully, or on sign-out. Never on a failed request. */
  clear: () => void;
}

const empty = {
  restaurantId: null,
  restaurantName: null,
  branchId: null,
  lines: [] as CartLine[],
  orderInstructions: '',
};

let counter = 0;
const newKey = () => `${Date.now().toString(36)}-${(counter++).toString(36)}`;

export const useCart = create<CartState>()((set, get) => ({
  ...empty,

  addLine: (restaurant, line, opts = {}) => {
    const state = get();
    const otherRestaurant = state.restaurantId && state.restaurantId !== restaurant.id;
    if (otherRestaurant && !opts.replace) return false;

    const base = otherRestaurant ? { ...empty } : state;
    set({
      restaurantId: restaurant.id,
      restaurantName: restaurant.name,
      branchId: restaurant.branchId,
      lines: [...base.lines, { ...line, quantity: Math.max(1, Math.floor(line.quantity)), key: newKey() }],
      orderInstructions: base.orderInstructions,
    });
    return true;
  },

  updateLine: (key, patch) =>
    set((s) => ({ lines: s.lines.map((l) => (l.key === key ? { ...l, ...patch } : l)) })),

  setQuantity: (key, quantity) => {
    if (quantity < 1) return get().removeLine(key);
    set((s) => ({ lines: s.lines.map((l) => (l.key === key ? { ...l, quantity: Math.floor(quantity) } : l)) }));
  },

  removeLine: (key) =>
    set((s) => {
      const lines = s.lines.filter((l) => l.key !== key);
      return lines.length ? { lines } : { ...empty };
    }),

  setOrderInstructions: (orderInstructions) => set({ orderInstructions }),

  clear: () => set({ ...empty }),
}));

/** Selectors */
export const selectItemCount = (s: CartState) => s.lines.reduce((n, l) => n + l.quantity, 0);
/** Display-only subtotal from the last server prices. The real breakdown comes from the server. */
export const selectSubtotalPreview = (s: CartState) => s.lines.reduce((n, l) => n + l.unitPrice * l.quantity, 0);
