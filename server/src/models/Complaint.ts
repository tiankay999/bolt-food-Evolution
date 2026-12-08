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
    /** "I didn't get my order at all": escalates straight to an agent (FR-4.5). */
    wholeOrderMissing: { type: Boolean, default: false },
    /** File names on disk (never sent to clients; served by GET /complaints/:id/photos/:n). */
    photos: {
      type: [String],
      default: [],
      validate: { validator: (v: string[]) => v.length <= 3, message: 'Up to 3 photos' },
    },
    /** FR-4.6: where a refund goes. The customer chooses; original payment method by default. */
    refundMethod: { type: String, enum: REFUND_METHODS, default: 'original' },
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
    /** Set once the agent issues the refund (at most one refund per complaint). */
    refundedAt: { type: Date },
    resolvedAt: { type: Date },
  },
  { timestamps: true, toJSON: jsonOptions(['photos']), toObject: jsonOptions(['photos']) },
);

// One open complaint per order at a time.
complaintSchema.index({ orderId: 1, status: 1 });

export type Complaint = InferSchemaType<typeof complaintSchema>;
export type ComplaintDoc = HydratedDocument<Complaint>;
export const ComplaintModel = model('Complaint', complaintSchema);
