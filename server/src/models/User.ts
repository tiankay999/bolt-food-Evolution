import { Schema, model, type InferSchemaType, type HydratedDocument } from 'mongoose';

import { ALLERGENS, ROLES } from '../types/domain';
import { addressSchema, jsonOptions } from './shared';

const userSchema = new Schema(
  {
    role: { type: String, enum: ROLES, required: true, default: 'customer' },
    name: { type: String, required: true, trim: true, maxlength: 80 },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true },
    phone: { type: String, trim: true, default: '' },
    allergies: { type: [{ type: String, enum: ALLERGENS }], default: [] },
    isStudent: { type: Boolean, default: false },
    /** Used for the loyalty discount (FR-6.3). */
    completedOrders: { type: Number, default: 0, min: 0 },
    savedAddresses: { type: [addressSchema], default: [] },
    /** FR-4.6: Bolt credit from refunds the customer chose to take as credit (pesewas). */
    boltCredit: { type: Number, default: 0, min: 0, validate: { validator: Number.isInteger, message: 'Money must be integer pesewas' } },
    /** Set for role = restaurant: the restaurant this staff account manages. */
    restaurantId: { type: Schema.Types.ObjectId, ref: 'Restaurant' },
  },
  {
    timestamps: true,
    toJSON: jsonOptions(['passwordHash']),
    toObject: jsonOptions(['passwordHash']),
  },
);

export type User = InferSchemaType<typeof userSchema>;
export type UserDoc = HydratedDocument<User>;
export const UserModel = model('User', userSchema);
