import { Schema, model, type InferSchemaType, type HydratedDocument } from 'mongoose';

import { COMPLAINT_STATUSES, COMPLAINT_TYPES, REFUND_METHODS } from '../types/domain';
import { jsonOptions, pesewas } from './shared';

/** FR-4. The chatbot/agent conversation is stored as ChatMessages with threadType = 'complaint'. */
const complaintSchema = new Schema(
  {
    orderId: { type: Schema.Types.ObjectId, ref: 'Order', required: true, index: true },
    customerId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    type: { type: String, enum: COMPLAINT_TYPES, required: true },
    description: { type: String, required: true, trim: true, maxlength: 1000 },
    photos: {
      type: [String],
      default: [],
      validate: { validator: (v: string[]) => v.length <= 3, message: 'Up to 3 photos' },
    },
    status: { type: String, enum: COMPLAINT_STATUSES, default: 'received', index: true },

    /** Number of customer ↔ bot exchanges so far (escalate after 3, FR-4.5). */
    botExchanges: { type: Number, default: 0, min: 0 },
    escalated: { type: Boolean, default: false },
    escalatedAt: { type: Date },
    escalationReason: { type: String },
    agentId: { type: Schema.Types.ObjectId, ref: 'User' },

    resolution: {
      type: new Schema(
        {
          note: { type: String, default: '' },
          refundAmount: { ...pesewas(false), default: 0 },
          refundMethod: { type: String, enum: REFUND_METHODS, default: 'original' },
        },
        { _id: false },
      ),
    },
    resolvedAt: { type: Date },
  },
  { timestamps: true, toJSON: jsonOptions(), toObject: jsonOptions() },
);

export type Complaint = InferSchemaType<typeof complaintSchema>;
export type ComplaintDoc = HydratedDocument<Complaint>;
export const ComplaintModel = model('Complaint', complaintSchema);
