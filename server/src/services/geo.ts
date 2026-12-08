import type { LatLng } from '../types/domain';

/** Fallback when the customer has no saved address: central Accra (Kwame Nkrumah Circle). */
export const ACCRA_CENTER: LatLng = { lat: 5.5717, lng: -0.2107 };

/** Straight-line distance in km (haversine). */
export function distanceKm(a: LatLng, b: LatLng): number {
  const R = 6371;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/** The item in `list` closest to `from`. */
export function nearest<T extends LatLng>(from: LatLng, list: T[]): { item: T; km: number } | null {
  let best: { item: T; km: number } | null = null;
  for (const item of list) {
    const km = distanceKm(from, item);
    if (!best || km < best.km) best = { item, km };
  }
  return best;
}
