import type { Allergen, SavedAddress } from '@/types/domain';
import type { AuthResponse, User } from '@/types/api';
import { api } from './client';

export async function login(email: string, password: string) {
  const { data } = await api.post<AuthResponse>('/auth/login', { email, password });
  return data;
}

export async function register(input: { name: string; email: string; password: string; phone?: string }) {
  const { data } = await api.post<AuthResponse>('/auth/register', input);
  return data;
}

export async function fetchMe() {
  const { data } = await api.get<{ user: User }>('/me');
  return data.user;
}

export async function updateMe(patch: { allergies?: Allergen[]; isStudent?: boolean; savedAddresses?: SavedAddress[] }) {
  const { data } = await api.patch<{ user: User }>('/me', patch);
  return data.user;
}
