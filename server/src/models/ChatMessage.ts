import { Schema, model, type InferSchemaType, type HydratedDocument } from 'mongoose';

import { CHAT_SENDER_ROLES, CHAT_THREAD_TYPES } from '../types/domain';
import { jsonOptions } from './shared';

/**
 * One message in a thread. `threadId` is the order id for order chats
 * (FR-1.1, FR-1.2) and the complaint id for complaint chats (FR-4.4).
 */
const chatMessageSchema = new Schema(
  {
    threadType: { type: String, enum: CHAT_THREAD_TYPES, required: true },
    threadId: { type: Schema.Types.ObjectId, required: true },
    senderId: { type: Schema.Types.ObjectId, ref: 'User' },
    senderRole: { type: String, enum: CHAT_SENDER_ROLES, required: true },
    text: { type: String, required: true, trim: true, maxlength: 1000 },
  },
  { timestamps: true, toJSON: jsonOptions(), toObject: jsonOptions() },
);

chatMessageSchema.index({ threadType: 1, threadId: 1, createdAt: 1 });

export type ChatMessage = InferSchemaType<typeof chatMessageSchema>;
export type ChatMessageDoc = HydratedDocument<ChatMessage>;
export const ChatMessageModel = model('ChatMessage', chatMessageSchema);
