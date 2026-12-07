import type { Allergen, Role, SavedAddress } from './domain';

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
