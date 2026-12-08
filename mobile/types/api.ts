import type { Allergen, DiscountType, OrderStatus, PaymentType, Pesewas, Role, SavedAddress } from './domain';

/** User as returned by the server (passwordHash is never sent). */
export interface User {
  id: string;
  role: Role;
  name: string;
  email: string;
  phone: string;
  allergies: Allergen[];
  isStudent: boolean;
  completedOrders: number;
  savedAddresses: SavedAddress[];
  restaurantId?: string;
  createdAt: string;
  updatedAt: string;
}

export interface AuthResponse {
  token: string;
  user: User;
}

/** Shape of every error body from the server. */
export interface ApiErrorBody {
  error: { code: string; message: string; details?: unknown };
}

// ---- Catalog (FR-5) ----

export interface RestaurantSummary {
  id: string;
  name: string;
  cuisine: string;
  logo: string;
  photo: string;
  rating: number;
  branch: { id: string; name: string; distanceKm: number };
  deliveryFee: Pesewas;
  etaMinutes: { min: number; max: number };
  prepMinutes: number;
}

export interface Ingredient {
  name: string;
  included: boolean;
  required: boolean;
  removable: boolean;
  extraPrice: Pesewas;
  allergens: Allergen[];
}

export interface MenuItem {
  id: string;
  restaurantId: string;
  name: string;
  description: string;
  category: string;
  photo: string;
  basePrice: Pesewas;
  rating: number;
  ratingCount: number;
  ingredients: Ingredient[];
  /** Allergens in the item as served by default. */
  allergens: Allergen[];
  /** The ones that clash with the signed-in customer's profile. */
  allergyWarnings: Allergen[];
}

export interface RestaurantDetail extends RestaurantSummary {
  branches: { id: string; name: string; lat: number; lng: number; opensAt: string; closesAt: string }[];
}

export interface PricedCustomization {
  action: 'remove' | 'add';
  ingredient: string;
  priceDelta: Pesewas;
}

/** POST /menu-items/:id/price */
export interface ItemPrice {
  basePrice: Pesewas;
  customizations: PricedCustomization[];
  unitPrice: Pesewas;
  allergens: Allergen[];
  allergyWarnings: Allergen[];
}

// ---- Orders (FR-6) ----

export interface Discount {
  type: DiscountType;
  label: string;
  amount: Pesewas;
}

export interface QuoteLine {
  menuItemId: string;
  name: string;
  quantity: number;
  basePrice: Pesewas;
  customizations: PricedCustomization[];
  unitPrice: Pesewas;
  lineTotal: Pesewas;
  allergens: Allergen[];
  specialInstructions: string;
}

export interface Quote {
  restaurant: { id: string; name: string };
  branch: { id: string; name: string; distanceKm: number };
  lines: QuoteLine[];
  pricing: {
    foodTotal: Pesewas;
    deliveryFeeBeforeWaiver: Pesewas;
    deliveryFee: Pesewas;
    serviceFee: Pesewas;
    vatAndLevies: Pesewas;
    discounts: Discount[];
    discountTotal: Pesewas;
    total: Pesewas;
  };
  freeDelivery: { threshold: Pesewas; qualified: boolean; amountToFreeDelivery: Pesewas };
  allergyWarnings: Allergen[];
  eta: { prepMinutes: number; minMinutes: number; maxMinutes: number };
}

export interface OrderEvent {
  type: string;
  status?: OrderStatus;
  at: string;
  data?: unknown;
}

export interface Order {
  id: string;
  customerId: string;
  /** Populated with name/cuisine/photo by the list and detail routes. */
  restaurantId: { id: string; name: string; cuisine: string; photo: string; branches?: { _id?: string; id?: string; name: string }[] } | string;
  branchId: string;
  courierId?: string;
  items: (QuoteLine & { id: string; checked: boolean })[];
  specialInstructions: string;
  customerAllergies: Allergen[];
  pricing: Omit<Quote['pricing'], 'deliveryFeeBeforeWaiver'>;
  paymentMethod: { type: PaymentType; label: string };
  status: OrderStatus;
  events: OrderEvent[];
  address: SavedAddress;
  eta?: string;
  predictedReadyAt?: string;
  createdAt: string;
  updatedAt: string;
}
