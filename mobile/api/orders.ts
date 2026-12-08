import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

import type { PaymentType, SavedAddress } from '@/types/domain';
import type { ChatMessage, ChatThread, Order, OrderView, Quote } from '@/types/api';
import { api } from './client';

export interface OrderRequest {
  restaurantId: string;
  address: SavedAddress;
  items: {
    menuItemId: string;
    quantity: number;
    customizations: { action: 'remove' | 'add'; ingredient: string }[];
    specialInstructions: string;
  }[];
  specialInstructions: string;
}

export async function fetchQuote(req: OrderRequest, signal?: AbortSignal) {
  const { data } = await api.post<{ quote: Quote }>('/orders/quote', req, { signal });
  return data.quote;
}

/** Places the order. `expectedTotal` is the total on screen: the server refuses (409) if it changed. */
export async function placeOrder(req: OrderRequest & { paymentType: PaymentType; expectedTotal: number }) {
  const { data } = await api.post<{ order: Order; pin: string }>('/orders', req);
  return data;
}

export async function fetchOrders() {
  const { data } = await api.get<{ orders: Order[] }>('/orders');
  return data.orders;
}

export async function fetchOrder(id: string, signal?: AbortSignal) {
  const { data } = await api.get<{ order: OrderView }>(`/orders/${id}`, { signal });
  return data.order;
}

/** FR-1.3: allowed only when rules.freeCancel says so; the server checks again. */
export async function cancelOrder(id: string) {
  const { data } = await api.post<{ order: OrderView }>(`/orders/${id}/cancel`);
  return data.order;
}

/** FR-1.4 */
export async function changeAddress(id: string, address: SavedAddress) {
  const { data } = await api.patch<{ order: OrderView }>(`/orders/${id}/address`, { address });
  return data.order;
}

/** FR-1.6 */
export async function decideBranchChange(id: string, decision: 'accept' | 'cancel') {
  const { data } = await api.post<{ order: OrderView }>(`/orders/${id}/branch-decision`, { decision });
  return data.order;
}

/** FR-2.4: live GPS for the final leg. */
export async function shareLiveLocation(id: string, location: { lat: number; lng: number } | null) {
  await api.put(`/orders/${id}/live-location`, location ?? { share: false });
}

// ---- Chat (FR-1.1 / 1.2) ----

export async function fetchChat(id: string, thread: ChatThread, signal?: AbortSignal) {
  const { data } = await api.get<{ messages: ChatMessage[]; canSend: boolean; reason?: string }>(
    `/orders/${id}/chat/${thread}`,
    { signal },
  );
  return data;
}

export async function postChat(id: string, thread: ChatThread, text: string) {
  const { data } = await api.post<{ message: ChatMessage }>(`/orders/${id}/chat/${thread}`, { text });
  return data.message;
}

// ---- Demo controls (Profile → Demo controls) ----

export type DemoAction = 'make-late' | 'branch-change' | 'assign-courier' | 'arrive';

export async function runDemo(id: string, action: DemoAction, body: Record<string, unknown> = {}) {
  const { data } = await api.post<{ order: OrderView }>(`/demo/orders/${id}/${action}`, body);
  return data.order;
}

/**
 * The server returns the delivery PIN only once and stores just a hash,
 * so the app keeps it in the device keychain to show on the tracking screen.
 */
const pinKey = (orderId: string) => `order_pin_${orderId}`;

export async function savePin(orderId: string, pin: string) {
  if (Platform.OS === 'web') return globalThis.localStorage?.setItem(pinKey(orderId), pin);
  await SecureStore.setItemAsync(pinKey(orderId), pin);
}

export async function loadPin(orderId: string): Promise<string | null> {
  if (Platform.OS === 'web') return globalThis.localStorage?.getItem(pinKey(orderId)) ?? null;
  return SecureStore.getItemAsync(pinKey(orderId));
}
