import type { LatLng } from '@/types/domain';
import type { DishResult, ItemPrice, MenuItem, RestaurantDetail, RestaurantSummary } from '@/types/api';
import { api } from './client';

export async function fetchRestaurants(at?: LatLng) {
  const { data } = await api.get<{ restaurants: RestaurantSummary[] }>('/restaurants', { params: at });
  return data.restaurants;
}

export async function fetchRestaurant(id: string, at?: LatLng) {
  const { data } = await api.get<{ restaurant: RestaurantDetail; menu: MenuItem[] }>(`/restaurants/${id}`, {
    params: at,
  });
  return data;
}

export async function fetchMenuItem(id: string) {
  const { data } = await api.get<{ item: MenuItem; restaurant: { id: string; name: string; cuisine: string; photo: string } }>(
    `/menu-items/${id}`,
  );
  return data;
}

/** Live price for a customized item. Pricing happens on the server only. */
export async function priceMenuItem(
  id: string,
  customizations: { action: 'remove' | 'add'; ingredient: string }[],
  signal?: AbortSignal,
) {
  const { data } = await api.post<ItemPrice>(`/menu-items/${id}/price`, { customizations }, { signal });
  return data;
}

/** Dishes across all restaurants. No query = best-rated dishes. */
export async function fetchDishes(params: { q?: string; cuisine?: string; limit?: number } = {}, signal?: AbortSignal) {
  const { data } = await api.get<{ items: DishResult[] }>('/menu-items', { params, signal });
  return data.items;
}
