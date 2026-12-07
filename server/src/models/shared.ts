import { Schema, type ToObjectOptions } from 'mongoose';

/**
 * JSON output for every model: `id` instead of `_id`, no `__v`.
 * Fields listed in `hidden` are never sent to clients.
 */
export function jsonOptions(hidden: string[] = []): ToObjectOptions {
  return {
    virtuals: true,
    versionKey: false,
    transform: (_doc, ret: Record<string, unknown>) => {
      delete ret._id;
      for (const key of hidden) delete ret[key];
      return ret;
    },
  };
}

export const latLngSchema = new Schema(
  {
    lat: { type: Number, required: true, min: -90, max: 90 },
    lng: { type: Number, required: true, min: -180, max: 180 },
  },
  { _id: false },
);

/** An address with a free-text landmark (FR-2.5). */
export const addressSchema = new Schema(
  {
    label: { type: String, required: true, trim: true, maxlength: 60 },
    lat: { type: Number, required: true, min: -90, max: 90 },
    lng: { type: Number, required: true, min: -180, max: 180 },
    landmark: { type: String, trim: true, maxlength: 200, default: '' },
  },
  { _id: false },
);

/** Integer pesewas, never negative. */
export const pesewas = (required = true) => ({
  type: Number,
  required,
  min: 0,
  validate: { validator: Number.isInteger, message: 'Money must be integer pesewas' },
});
