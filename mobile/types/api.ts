import type {
  Allergen,
  ComplaintStatus,
  ComplaintType,
  DiscountType,
  LatLng,
  OrderStatus,
  PaymentType,
  Pesewas,
  RefundMethod,
  Role,
  SavedAddress,
  VehicleType,
} from './domain';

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
  /** FR-4.6: refunds taken as Bolt credit (pesewas). */
  boltCredit: number;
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

/** GET /menu-items: a dish plus the restaurant that sells it. */
export interface DishResult extends MenuItem {
  restaurant: { id: string; name: string; cuisine: string; photo: string };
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
  /** The time promised at checkout (top of the quoted range). Lateness is measured against it. */
  promisedEta?: string;
  predictedReadyAt?: string;
  /** FR-2.2: when a courier will be assigned. */
  dispatchAt?: string;
  refund?: { amount: Pesewas; method: string; status: string; reason: string };
  cancelReason?: string;
  shareLiveLocation?: boolean;
  /** FR-3: how the delivery was proven. */
  deliveredWith?: 'pin' | 'photo';
  deliveredAt?: string;
  /** API path of the proof photo (needs the auth header). */
  proofPhotoUrl?: string;
  createdAt: string;
  updatedAt: string;
}

// ---- Live order (FR-1 / FR-2) ----

/** Result of a server rule: the app never decides on its own (fix #3). */
export interface RuleResult {
  allowed: boolean;
  reason?: string;
  /** For time-based rules: when it becomes allowed (ISO). */
  unlocksAt?: string;
}

export interface CourierProfile {
  id: string;
  firstName: string;
  photo: string;
  rating: number;
  deliveries: number;
  vehicleType: VehicleType;
  vehicleModel: string;
  plate: string;
  /** Proxy number: the real one never reaches the app. */
  maskedPhone: string;
}

export type TrackingLeg = 'to_branch' | 'waiting' | 'to_customer' | 'at_door';

/** GET /orders/:id */
export interface OrderView extends Omit<Order, 'restaurantId'> {
  restaurantId: string;
  restaurant: { id: string; name: string; cuisine: string; photo: string };
  branch: LatLng & { id: string; name: string };
  courier: CourierProfile | null;
  courierLocation: LatLng | null;
  tracking?: { leg: TrackingLeg; from: LatLng; to: LatLng; startAt: string; endAt: string };
  lateMinutes: number;
  branchChange: {
    status: 'pending';
    toBranch: LatLng & { id: string; name: string };
    newEta: string;
    expiresAt: string;
    secondsLeft: number;
  } | null;
  rules: {
    freeCancel: RuleResult;
    changeAddress: RuleResult;
    chatRestaurant: RuleResult;
    chatCourier: RuleResult;
    /** FR-4.1: report an issue within 24 h of delivery. */
    complain: { allowed: boolean; reason?: string; deadline?: string };
  };
  /** Latest report on this order, if any. */
  complaint: { id: string; status: ComplaintStatus } | null;
  serverTime: string;
}

export type ChatThread = 'restaurant' | 'courier';

export interface ChatMessage {
  id: string;
  threadType: string;
  threadId: string;
  senderId: string;
  senderRole: Role;
  text: string;
  createdAt: string;
}

// ---- Courier and restaurant (FR-3) ----

/** GET /courier/orders/current */
export interface CourierOrder {
  id: string;
  status: OrderStatus;
  createdAt: string;
  restaurant: { id: string; name: string };
  branch: LatLng & { id: string; name: string };
  customer: { firstName: string };
  address: SavedAddress;
  customerLocation: LatLng | null;
  items: { id: string; name: string; quantity: number }[];
  specialInstructions: string;
  tracking: OrderView['tracking'] | null;
  courierLocation: LatLng | null;
  eta?: string;
  pin: { attemptsLeft: number; locked: boolean; used: boolean };
  canPickUp: boolean;
  canUploadProof: boolean;
  deliveredWith: 'pin' | 'photo' | null;
  deliveredAt: string | null;
  cancelReason: string | null;
}

/** GET /restaurant/orders */
export interface KitchenOrder {
  id: string;
  code: string;
  status: OrderStatus;
  createdAt: string;
  customer: { firstName: string };
  customerAllergies: Allergen[];
  specialInstructions: string;
  items: {
    id: string;
    name: string;
    quantity: number;
    customizations: PricedCustomization[];
    allergens: Allergen[];
    specialInstructions: string;
    checked: boolean;
  }[];
  predictedReadyAt?: string;
  readyAt?: string;
  courier: { firstName: string; vehicleModel: string; plate: string; arrivesAt: string | null; atRestaurant: boolean } | null;
  markReady: { allowed: boolean; reason?: string };
}

// ---- Complaints (FR-4) ----

export interface ComplaintMessage {
  id: string;
  senderRole: Role | 'bot' | 'system';
  senderId?: string;
  text: string;
  createdAt: string;
}

export interface ComplaintSummary {
  id: string;
  orderId: string;
  type: ComplaintType;
  typeLabel: string;
  status: ComplaintStatus;
  description: string;
  escalated: boolean;
  createdAt: string;
  restaurantName: string;
}

/** GET /complaints/:id */
export interface ComplaintDetail extends Omit<ComplaintSummary, 'restaurantName'> {
  wholeOrderMissing: boolean;
  photoUrls: string[];
  refundMethod: RefundMethod;
  botExchanges: number;
  escalationReason?: string;
  escalationLabel: string | null;
  refundedAt?: string;
  resolvedAt?: string;
  resolution?: { note: string; refundAmount: Pesewas; refundMethod: RefundMethod };
  order: {
    id: string;
    restaurant: { name: string; photo: string };
    items: { name: string; quantity: number; lineTotal: Pesewas }[];
    total: Pesewas;
    deliveryFee: Pesewas;
    paymentLabel: string;
    deliveredAt?: string;
    deliveredWith?: 'pin' | 'photo';
    createdAt: string;
    refundable: Pesewas;
  };
  customer: { name: string; email: string } | null;
  messages: ComplaintMessage[];
  timeline: { received: string; underReview: string | null; resolved: string | null };
  canChangeRefundMethod: boolean;
  canRefund: boolean;
  canResolve: boolean;
  canMessage: boolean;
  botExchangesLeft: number;
  suggestions: string[];
}

/** GET /agent/complaints */
export interface AgentQueueItem {
  id: string;
  type: ComplaintType;
  typeLabel: string;
  status: ComplaintStatus;
  description: string;
  photoCount: number;
  escalatedAt?: string;
  escalationLabel: string | null;
  urgent: boolean;
  refundMethod: RefundMethod;
  refunded: boolean;
  resolvedAt?: string;
  customerName: string;
  restaurantName: string;
  orderTotal: Pesewas;
}
