import type { CourierOrder, KitchenOrder } from '@/types/api';
import { api } from './client';
import { appendImage, type PickedImage } from './upload';

// ---- Courier (FR-3.2 / 3.3) ----

export async function fetchCurrentDelivery(signal?: AbortSignal) {
  const { data } = await api.get<{
    courier: { id: string; firstName: string; vehicleModel: string; plate: string };
    order: CourierOrder | null;
  }>('/courier/orders/current', { signal });
  return data;
}

export async function confirmPickup(orderId: string) {
  const { data } = await api.post<{ order: CourierOrder }>(`/orders/${orderId}/pickup`);
  return data.order;
}

/** Throws ApiError with code pin_wrong / pin_locked / pin_used and details.attemptsLeft. */
export async function verifyDeliveryPin(orderId: string, pin: string) {
  const { data } = await api.post<{ order: CourierOrder }>(`/orders/${orderId}/verify-pin`, { pin });
  return data.order;
}

/** Uploads the door photo (multipart "photo"). Marks the order delivered. */
export async function uploadProofPhoto(orderId: string, photo: PickedImage) {
  const form = new FormData();
  await appendImage(form, 'photo', photo, 'proof');
  const { data } = await api.post<{ order: CourierOrder }>(`/orders/${orderId}/proof-photo`, form, {
    headers: { 'Content-Type': 'multipart/form-data' },
    timeout: 60_000,
  });
  return data.order;
}

// ---- Restaurant (FR-3.4 / FR-5.3) ----

export async function fetchKitchenOrders(signal?: AbortSignal) {
  const { data } = await api.get<{ orders: KitchenOrder[] }>('/restaurant/orders', { signal });
  return data.orders;
}

export async function acceptOrder(orderId: string) {
  const { data } = await api.post<{ order: KitchenOrder }>(`/orders/${orderId}/accept`);
  return data.order;
}

export async function checkItem(orderId: string, itemId: string, checked: boolean) {
  const { data } = await api.patch<{ order: KitchenOrder }>(`/orders/${orderId}/items/${itemId}`, { checked });
  return data.order;
}

export async function markOrderReady(orderId: string) {
  const { data } = await api.post<{ order: KitchenOrder }>(`/orders/${orderId}/ready`);
  return data.order;
}
