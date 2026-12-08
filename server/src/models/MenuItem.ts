import { Schema, model, type InferSchemaType, type HydratedDocument } from 'mongoose';

import { ALLERGENS } from '../types/domain';
import { jsonOptions, pesewas } from './shared';

/**
 * FR-5.1. How the price works:
 * - `included: true`  → part of the item by default. If `removable` and removed,
 *   `extraPrice` is taken off (e.g. peanuts −GH¢5).
 * - `included: false` → an optional extra. Adding it costs `extraPrice`.
 * - `required: true`  → can never be removed.
 */
const ingredientSchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    included: { type: Boolean, default: true },
    required: { type: Boolean, default: false },
    removable: { type: Boolean, default: true },
    extraPrice: { ...pesewas(false), default: 0 },
    allergens: { type: [{ type: String, enum: ALLERGENS }], default: [] },
  },
  { _id: false },
);

const menuItemSchema = new Schema(
  {
    restaurantId: { type: Schema.Types.ObjectId, ref: 'Restaurant', required: true, index: true },
    name: { type: String, required: true, trim: true },
    description: { type: String, default: '' },
    category: { type: String, default: 'Mains' },
    photo: { type: String, default: '' },
    basePrice: pesewas(),
    rating: { type: Number, min: 0, max: 5, default: 0 },
    ratingCount: { type: Number, min: 0, default: 0 },
    ingredients: { type: [ingredientSchema], default: [] },
    available: { type: Boolean, default: true },
  },
  { timestamps: true, toJSON: jsonOptions(), toObject: jsonOptions() },
);

menuItemSchema.path('ingredients').validate(function (list: { required: boolean; removable: boolean }[]) {
  return list.every((i) => !(i.required && i.removable));
}, 'A required ingredient cannot be removable');

export type MenuItem = InferSchemaType<typeof menuItemSchema>;
export type MenuItemDoc = HydratedDocument<MenuItem>;
export const MenuItemModel = model('MenuItem', menuItemSchema);
