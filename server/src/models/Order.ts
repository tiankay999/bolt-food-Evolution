import { Schema, model, type InferSchemaType, type HydratedDocument } from 'mongoose';

import {
  ALLERGENS,
  BRANCH_CHANGE_STATUSES,
  CUSTOMIZATION_ACTIONS,
  DELIVERY_PROOF_METHODS,
  DISCOUNT_TYPES,
  ORDER_STATUSES,
  PAYMENT_TYPES,
  REFUND_METHODS,
  REFUND_STATUSES,
} from '../types/domain';
import { addressSchema, jsonOptions, latLngSchema, pesewas } from './shared';

/** One ingredient change on a line item (FR-5.2). Prices are snapshots taken at order time. */
const customizationSchema = new Schema(
  {
    action: { type: String, enum: CUSTOMIZATION_ACTIONS, required: true },
    ingredient: { type: String, required: true },
    /** For `substitute`: the ingredient put in its place. */
    substituteWith: { type: String },
    /** Signed pesewas: negative for a removal credit, positive for an extra. */
    priceDelta: {
      type: Number,
      required: true,
      validate: { validator: Number.isInteger, message: 'Money must be integer pesewas' },
    },
  },
  { _id: false },
);

const orderItemSchema = new Schema(
  {
    menuItemId: { type: Schema.Types.ObjectId, ref: 'MenuItem', required: true },
    name: { type: String, required: true },
    quantity: { type: Number, required: true, min: 1, max: 50 },
    basePrice: pesewas(),
    customizations: { type: [customizationSchema], default: [] },
    /** basePrice + sum(priceDelta), per unit. */
    unitPrice: pesewas(),
    lineTotal: pesewas(),
    /** Allergens left in the item after customization, for the restaurant view. */
    allergens: { type: [{ type: String, enum: ALLERGENS }], default: [] },
    specialInstructions: { type: String, maxlength: 300, default: '' },
    /** Restaurant checklist tick (FR-3.4). */
    checked: { type: Boolean, default: false },
  },
  { toJSON: jsonOptions(), toObject: jsonOptions() },
);

const discountSchema = new Schema(
  {
    type: { type: String, enum: DISCOUNT_TYPES, required: true },
    label: { type: String, required: true },
    amount: pesewas(),
  },
  { _id: false },
);

/** Itemized breakdown (FR-6.1). Calculated on the server only. */
const pricingSchema = new Schema(
  {
    foodTotal: pesewas(),
    deliveryFee: pesewas(),
    serviceFee: pesewas(),
    vatAndLevies: pesewas(),
    discounts: { type: [discountSchema], default: [] },
    discountTotal: pesewas(),
    total: pesewas(),
  },
  { _id: false },
);

export const TRACKING_LEGS = ['to_branch', 'waiting', 'to_customer', 'at_door'] as const;

/** Where the courier is heading right now. Position = straight-line interpolation from→to over startAt→endAt. */
const trackingSchema = new Schema(
  {
    leg: { type: String, enum: TRACKING_LEGS, required: true },
    from: { type: latLngSchema, required: true },
    to: { type: latLngSchema, required: true },
    startAt: { type: Date, required: true },
    endAt: { type: Date, required: true },
  },
  { _id: false },
);

/** Every status change and notable action is appended here and emitted on `order:<id>`. */
const orderEventSchema = new Schema(
  {
    type: { type: String, required: true },
    status: { type: String, enum: ORDER_STATUSES },
    at: { type: Date, required: true, default: () => new Date() },
    byUserId: { type: Schema.Types.ObjectId, ref: 'User' },
    data: { type: Schema.Types.Mixed },
  },
  { _id: false },
);

const paymentMethodSchema = new Schema(
  {
    type: { type: String, enum: PAYMENT_TYPES, required: true },
    /** Display label only, e.g. "MTN MoMo 024 ••• 5512" or "Card •••• 0291". No card data stored. */
    label: { type: String, required: true },
  },
  { _id: false },
);

/** FR-1.6: pending move to another branch, awaiting the customer's answer. */
const branchChangeSchema = new Schema(
  {
    fromBranchId: { type: Schema.Types.ObjectId, required: true },
    toBranchId: { type: Schema.Types.ObjectId, required: true },
    newEta: { type: Date, required: true },
    expiresAt: { type: Date, required: true },
    status: { type: String, enum: BRANCH_CHANGE_STATUSES, default: 'pending' },
  },
  { _id: false },
);

const refundSchema = new Schema(
  {
    amount: pesewas(),
    /** FR-4.6: original payment method by default. */
    method: { type: String, enum: REFUND_METHODS, default: 'original' },
    status: { type: String, enum: REFUND_STATUSES, default: 'pending' },
    reason: { type: String, default: '' },
    complaintId: { type: Schema.Types.ObjectId, ref: 'Complaint' },
    issuedAt: { type: Date, default: () => new Date() },
  },
  { _id: false },
);

const orderSchema = new Schema(
  {
    customerId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    restaurantId: { type: Schema.Types.ObjectId, ref: 'Restaurant', required: true, index: true },
    branchId: { type: Schema.Types.ObjectId, required: true },
    courierId: { type: Schema.Types.ObjectId, ref: 'Courier', index: true },

    items: {
      type: [orderItemSchema],
      validate: { validator: (v: unknown[]) => v.length > 0, message: 'An order needs at least one item' },
    },
    specialInstructions: { type: String, maxlength: 300, default: '' },
    /** Customer allergies copied at order time, shown prominently to the restaurant (FR-5.3). */
    customerAllergies: { type: [{ type: String, enum: ALLERGENS }], default: [] },

    pricing: { type: pricingSchema, required: true },
    paymentMethod: { type: paymentMethodSchema, required: true },

    status: { type: String, enum: ORDER_STATUSES, default: 'placed', index: true },
    events: { type: [orderEventSchema], default: [] },

    address: { type: addressSchema, required: true },
    /** The address at order time. FR-1.4 measures the courier's distance from this one. */
    originalAddress: { type: addressSchema },
    /** FR-2.4: customer chose to share live GPS for the final leg. */
    shareLiveLocation: { type: Boolean, default: false },

    /** Current estimated delivery time, refreshed at least every 60 s while active (FR-1.5). */
    eta: { type: Date },
    /** The delivery time promised when the order was placed. Lateness and free cancel (FR-1.3) use this. */
    promisedEta: { type: Date },
    /** Predicted time the food is ready (FR-2.1 / 2.2). */
    predictedReadyAt: { type: Date },
    /** FR-2.2: when to assign a courier so they reach the branch ≤ 5 min after the food is ready. */
    dispatchAt: { type: Date },
    acceptedAt: { type: Date },
    readyAt: { type: Date },
    /** Restaurant staff member who started the checklist. The simulator then leaves the kitchen to them. */
    kitchenHandledBy: { type: Schema.Types.ObjectId, ref: 'User' },
    courierAssignedAt: { type: Date },
    pickedUpAt: { type: Date },
    tracking: { type: trackingSchema },
    /** FR-2.4: the customer's live position for the final leg, when they share it. */
    customerLocation: { type: latLngSchema },
    branchChange: { type: branchChangeSchema },

    /** bcrypt hash of the 4-digit delivery PIN (FR-3.1). Never sent to clients. Cleared once used. */
    pinHash: { type: String },
    /** Set when the right PIN is entered: the PIN can't be used again (single use, NFR-S4). */
    pinUsedAt: { type: Date },
    /** Wrong PIN entries. After PIN_RULES.maxAttempts the PIN locks and only a photo can prove delivery. */
    pinAttempts: { type: Number, default: 0, min: 0 },
    /** API path of the proof photo (auth required to view). */
    proofPhotoUrl: { type: String },
    /** File name on disk. Never sent to clients. */
    proofPhotoFile: { type: String },
    deliveredWith: { type: String, enum: DELIVERY_PROOF_METHODS },
    deliveredAt: { type: Date },

    cancelledAt: { type: Date },
    cancelReason: { type: String },
    refund: { type: refundSchema },
  },
  {
    timestamps: true,
    // The simulator and the API both save orders: a stale save fails instead of overwriting.
    optimisticConcurrency: true,
    toJSON: jsonOptions(['pinHash', 'proofPhotoFile']),
    toObject: jsonOptions(['pinHash', 'proofPhotoFile']),
  },
);

/**
 * FR-3.5: an order can never be saved as delivered without a used PIN or a proof photo,
 * whatever code path tries it.
 */
orderSchema.pre('validate', function (this: HydratedDocument<InferSchemaType<typeof orderSchema>>) {
  if (this.status !== 'delivered') return;
  const proven =
    (this.deliveredWith === 'pin' && !!this.pinUsedAt) || (this.deliveredWith === 'photo' && !!this.proofPhotoFile);
  if (!proven) this.invalidate('status', 'An order can only be delivered with the customer PIN or a proof photo.');
});

export type Order = InferSchemaType<typeof orderSchema>;
export type OrderDoc = HydratedDocument<Order>;
export const OrderModel = model('Order', orderSchema);
