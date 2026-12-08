import type { AgentQueueItem, ComplaintDetail, ComplaintSummary } from '@/types/api';
import type { ComplaintType, RefundMethod } from '@/types/domain';
import { api } from './client';
import { appendImage, type PickedImage } from './upload';

export interface NewComplaint {
  orderId: string;
  type: ComplaintType;
  description: string;
  wholeOrderMissing: boolean;
  photos: PickedImage[];
}

/** POST /complaints (multipart). */
export async function submitComplaint(c: NewComplaint) {
  const form = new FormData();
  form.append('orderId', c.orderId);
  form.append('type', c.type);
  form.append('description', c.description);
  if (c.wholeOrderMissing) form.append('wholeOrderMissing', 'true');
  for (const [i, p] of c.photos.entries()) await appendImage(form, 'photos', p, `issue-${i + 1}`);
  const { data } = await api.post<{ complaint: ComplaintDetail }>('/complaints', form, {
    headers: { 'Content-Type': 'multipart/form-data' },
    timeout: 60_000,
  });
  return data.complaint;
}

export async function fetchComplaints(signal?: AbortSignal) {
  const { data } = await api.get<{ complaints: ComplaintSummary[] }>('/complaints', { signal });
  return data.complaints;
}

export async function fetchComplaint(id: string, signal?: AbortSignal) {
  const { data } = await api.get<{ complaint: ComplaintDetail }>(`/complaints/${id}`, { signal });
  return data.complaint;
}

export async function sendComplaintMessage(id: string, text: string) {
  const { data } = await api.post<{ complaint: ComplaintDetail }>(`/complaints/${id}/messages`, { text });
  return data.complaint;
}

export async function setRefundMethod(id: string, method: RefundMethod) {
  const { data } = await api.patch<{ complaint: ComplaintDetail }>(`/complaints/${id}/refund-method`, { method });
  return data.complaint;
}

// ---- Agent ----

export async function fetchAgentQueue(status: 'open' | 'resolved', signal?: AbortSignal) {
  const { data } = await api.get<{ complaints: AgentQueueItem[] }>('/agent/complaints', { params: { status }, signal });
  return data.complaints;
}

export async function refundComplaint(id: string, amount: number) {
  const { data } = await api.post<{ complaint: ComplaintDetail }>(`/agent/complaints/${id}/refund`, { amount });
  return data.complaint;
}

export async function resolveComplaint(id: string, note: string) {
  const { data } = await api.post<{ complaint: ComplaintDetail }>(`/agent/complaints/${id}/resolve`, { note });
  return data.complaint;
}
