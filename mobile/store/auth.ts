import { create } from 'zustand';

import * as authApi from '@/api/auth';
import { ApiError, errorMessage, setUnauthorizedHandler } from '@/api/client';
import { closeSocket } from '@/api/socket';
import { clearToken, getToken, setToken } from '@/api/token';
import type { User } from '@/types/api';
import { useCart } from './cart';

/**
 * - loading:     checking the saved token at startup
 * - unreachable: there is a saved token but the server can't be reached (show retry)
 * - signedOut / signedIn
 */
export type AuthStatus = 'loading' | 'unreachable' | 'signedOut' | 'signedIn';

interface AuthState {
  status: AuthStatus;
  user: User | null;
  startupError: string | null;

  /** Run once at app start: restore the session from the saved token. */
  bootstrap: () => Promise<void>;
  signIn: (email: string, password: string) => Promise<void>;
  register: (input: { name: string; email: string; password: string; phone?: string }) => Promise<void>;
  signOut: () => Promise<void>;
  /** Replace the user after a profile change (e.g. PATCH /me). */
  setUser: (user: User) => void;
}

export const useAuth = create<AuthState>()((set, get) => ({
  status: 'loading',
  user: null,
  startupError: null,

  bootstrap: async () => {
    set({ status: 'loading', startupError: null });
    const token = await getToken();
    if (!token) return set({ status: 'signedOut', user: null });

    try {
      const user = await authApi.fetchMe();
      set({ status: 'signedIn', user });
    } catch (err) {
      if (err instanceof ApiError && err.isNetwork) {
        // Keep the token: the session may still be valid once the server is back.
        return set({ status: 'unreachable', startupError: err.message });
      }
      await clearToken();
      set({ status: 'signedOut', user: null });
    }
  },

  signIn: async (email, password) => {
    const { token, user } = await authApi.login(email.trim(), password);
    await setToken(token);
    set({ status: 'signedIn', user });
  },

  register: async (input) => {
    const { token, user } = await authApi.register(input);
    await setToken(token);
    set({ status: 'signedIn', user });
  },

  signOut: async () => {
    await clearToken();
    closeSocket();
    useCart.getState().clear();
    set({ status: 'signedOut', user: null, startupError: null });
  },

  setUser: (user) => {
    if (get().status === 'signedIn') set({ user });
  },
}));

// Any 401 from a private route (expired/invalid token) signs the user out.
setUnauthorizedHandler(() => {
  if (useAuth.getState().status === 'signedIn') {
    useAuth.getState().signOut().catch((err) => console.warn('Sign-out failed:', errorMessage(err)));
  }
});
