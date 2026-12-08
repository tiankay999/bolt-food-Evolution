import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

import type { PaymentType, SavedAddress } from '@/types/domain';
import type { Order, Quote } from '@/types/api';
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

export async function fetchOrder(id: string) {
  const { data } = await api.get<{ order: Order }>(`/orders/${id}`);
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
