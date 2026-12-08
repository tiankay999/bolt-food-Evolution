import { Schema, model, type InferSchemaType, type HydratedDocument } from 'mongoose';

import { jsonOptions } from './shared';

const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;

const branchSchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    lat: { type: Number, required: true },
    lng: { type: Number, required: true },
    /** Local time, "HH:mm" (Africa/Accra). */
    opensAt: { type: String, required: true, match: HHMM },
    closesAt: { type: String, required: true, match: HHMM },
  },
  { toJSON: jsonOptions(), toObject: jsonOptions() },
);

const restaurantSchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    cuisine: { type: String, required: true, trim: true },
    logo: { type: String, default: '' },
    /** Cover photo URL for the list and restaurant header. Empty = the app shows a placeholder. */
    photo: { type: String, default: '' },
    rating: { type: Number, min: 0, max: 5, default: 0 },
    branches: {
      type: [branchSchema],
      validate: { validator: (v: unknown[]) => v.length > 0, message: 'A restaurant needs a branch' },
    },
    /** Minutes it took to prepare recent orders, newest last. Feeds FR-2.1 prediction. */
    prepHistoryMinutes: { type: [Number], default: [] },
  },
  { timestamps: true, toJSON: jsonOptions(), toObject: jsonOptions() },
);

export type Restaurant = InferSchemaType<typeof restaurantSchema>;
export type RestaurantDoc = HydratedDocument<Restaurant>;
export const RestaurantModel = model('Restaurant', restaurantSchema);
