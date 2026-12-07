import { Schema, model, type InferSchemaType, type HydratedDocument } from 'mongoose';

import { VEHICLE_TYPES } from '../types/domain';
import { jsonOptions, latLngSchema } from './shared';

/**
 * The public courier profile shown to customers (FR-6.4).
 * Only `maskedPhone` is ever exposed; the real number stays on the User (NFR-S3).
 */
const courierSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
    firstName: { type: String, required: true, trim: true },
    photo: { type: String, default: '' },
    vehicleType: { type: String, enum: VEHICLE_TYPES, required: true },
    vehicleModel: { type: String, required: true },
    plate: { type: String, required: true, uppercase: true, trim: true },
    rating: { type: Number, min: 0, max: 5, default: 5 },
    deliveries: { type: Number, min: 0, default: 0 },
    maskedPhone: { type: String, required: true },
    location: { type: latLngSchema, required: true },
    available: { type: Boolean, default: true },
  },
  { timestamps: true, toJSON: jsonOptions(), toObject: jsonOptions() },
);

export type Courier = InferSchemaType<typeof courierSchema>;
export type CourierDoc = HydratedDocument<Courier>;
export const CourierModel = model('Courier', courierSchema);
