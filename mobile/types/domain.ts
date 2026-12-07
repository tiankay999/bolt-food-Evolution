// COPY of server/src/types/domain.ts. Edit the server file first, then copy it here.
/**
 * Shared domain types and enums. The mobile app gets a copy of this file later
 * (see conventions), so keep it free of server-only imports.
 *
 * Money is always an integer number of pesewas (GH¢1 = 100 pesewas).
 */

export type Pesewas = number;

export const ROLES = ['customer', 'courier', 'restaurant', 'agent'] as const;
export type Role = (typeof ROLES)[number];

/** Allergen vocabulary used by menu ingredients and user profiles (FR-5.3). */
export const ALLERGENS = [
  'peanuts',
  'tree_nuts',
  'gluten',
  'dairy',
  'egg',
  'soy',
  'fish',
  'shellfish',
  'sesame',
] as const;
export type Allergen = (typeof ALLERGENS)[number];

export const ORDER_STATUSES = [
  'placed',
  'accepted',
  'preparing',
  'ready',
  'picked_up',
  'arriving',
  'delivered',
  'cancelled',
] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

export const CUSTOMIZATION_ACTIONS = ['remove', 'add', 'substitute'] as const;
export type CustomizationAction = (typeof CUSTOMIZATION_ACTIONS)[number];

export const PAYMENT_TYPES = ['momo', 'card'] as const;
export type PaymentType = (typeof PAYMENT_TYPES)[number];

export const REFUND_METHODS = ['original', 'credit'] as const;
export type RefundMethod = (typeof REFUND_METHODS)[number];

export const REFUND_STATUSES = ['pending', 'completed'] as const;
export type RefundStatus = (typeof REFUND_STATUSES)[number];

export const DISCOUNT_TYPES = ['student', 'loyalty'] as const;
export type DiscountType = (typeof DISCOUNT_TYPES)[number];

export const BRANCH_CHANGE_STATUSES = ['pending', 'accepted', 'cancelled', 'expired'] as const;
export type BranchChangeStatus = (typeof BRANCH_CHANGE_STATUSES)[number];

export const DELIVERY_PROOF_METHODS = ['pin', 'photo'] as const;
export type DeliveryProofMethod = (typeof DELIVERY_PROOF_METHODS)[number];

export const COMPLAINT_TYPES = [
  'missing_item',
  'wrong_item',
  'late_delivery',
  'cold_food',
  'other',
] as const;
export type ComplaintType = (typeof COMPLAINT_TYPES)[number];

export const COMPLAINT_STATUSES = ['received', 'under_review', 'resolved'] as const;
export type ComplaintStatus = (typeof COMPLAINT_STATUSES)[number];

/** Chat threads: FR-1.1 (courier), FR-1.2 (restaurant), FR-4.4/4.5 (complaint bot + agent). */
export const CHAT_THREAD_TYPES = ['order_courier', 'order_restaurant', 'complaint'] as const;
export type ChatThreadType = (typeof CHAT_THREAD_TYPES)[number];

export const CHAT_SENDER_ROLES = [...ROLES, 'bot', 'system'] as const;
export type ChatSenderRole = (typeof CHAT_SENDER_ROLES)[number];

export const VEHICLE_TYPES = ['motorbike', 'bicycle', 'car'] as const;
export type VehicleType = (typeof VEHICLE_TYPES)[number];

export interface LatLng {
  lat: number;
  lng: number;
}

export interface SavedAddress extends LatLng {
  label: string;
  /** Free-text landmark, e.g. "Call me at the gate" (FR-2.5). */
  landmark?: string;
}
