import type { MenuItemDoc, RestaurantDoc, UserDoc } from '../models';
import type { Allergen, LatLng } from '../types/domain';
import { badRequest } from '../utils/httpError';
import { deliveryFeeFor } from '../config/pricing';
import { estimateDelivery } from './eta';
import { ACCRA_CENTER, nearest } from './geo';
import { allergensOf, allergyConflicts, type PricedIngredient } from './menuPricing';

/**
 * Where to deliver for estimates: ?lat&lng if given, else the customer's first
 * saved address, else central Accra.
 */
export function deliveryPoint(query: Record<string, unknown>, user: UserDoc | null): LatLng {
  const { lat, lng } = query;
  if (lat !== undefined || lng !== undefined) {
    const la = Number(lat);
    const ln = Number(lng);
    if (!Number.isFinite(la) || la < -90 || la > 90 || !Number.isFinite(ln) || ln < -180 || ln > 180) {
      throw badRequest('lat and lng must both be valid coordinates');
    }
    return { lat: la, lng: ln };
  }
  const saved = user?.savedAddresses?.[0];
  return saved ? { lat: saved.lat, lng: saved.lng } : ACCRA_CENTER;
}

/** List card data: nearest branch, distance, delivery fee and time. */
export function restaurantSummary(r: RestaurantDoc, to: LatLng) {
  const branches = r.branches.map((b) => ({ id: String(b._id), name: b.name, lat: b.lat, lng: b.lng }));
  const near = nearest(to, branches);
  if (!near) throw new Error(`Restaurant ${r.id} has no branches`);
  const distanceKm = Math.round(near.km * 10) / 10;
  const eta = estimateDelivery(r.prepHistoryMinutes, near.km);

  return {
    id: r.id as string,
    name: r.name,
    cuisine: r.cuisine,
    logo: r.logo,
    photo: r.photo,
    rating: r.rating,
    branch: { id: near.item.id, name: near.item.name, distanceKm },
    deliveryFee: deliveryFeeFor(near.km),
    etaMinutes: { min: eta.minMinutes, max: eta.maxMinutes },
    prepMinutes: eta.prepMinutes,
  };
}

/** A menu item with its default allergens and the ones that clash with the customer's profile. */
export function menuItemView(item: MenuItemDoc, userAllergies: Allergen[]) {
  const allergens = allergensOf(item.ingredients as unknown as PricedIngredient[]);
  return {
    ...item.toJSON(),
    allergens,
    allergyWarnings: allergyConflicts(allergens, userAllergies),
  };
}
