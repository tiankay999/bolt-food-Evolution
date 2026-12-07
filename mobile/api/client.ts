import axios, { AxiosError } from 'axios';

import type { ApiErrorBody } from '@/types/api';
import { API_URL } from './config';
import { getToken } from './token';

/** Every failed request is turned into this, so screens show one kind of error. */
export class ApiError extends Error {
  constructor(
    message: string,
    /** HTTP status, or 0 when the server couldn't be reached. */
    public status: number,
    public code: string,
    public details?: unknown,
  ) {
    super(message);
  }

  get isNetwork() {
    return this.status === 0;
  }
}

export const api = axios.create({
  baseURL: API_URL,
  timeout: 15_000,
  headers: { 'Content-Type': 'application/json' },
});

api.interceptors.request.use(async (config) => {
  const token = await getToken();
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

/** Called on any 401 so the auth store can sign the user out. Set by store/auth.ts. */
let onUnauthorized: (() => void) | null = null;
export function setUnauthorizedHandler(fn: () => void) {
  onUnauthorized = fn;
}

api.interceptors.response.use(
  (res) => res,
  (err: AxiosError<ApiErrorBody>) => {
    if (!err.response) {
      const timedOut = err.code === 'ECONNABORTED';
      return Promise.reject(
        new ApiError(
          timedOut
            ? 'The server took too long to answer. Try again.'
            : `Can't reach the server at ${API_URL}. Check that it's running and that your phone is on the same Wi-Fi.`,
          0,
          timedOut ? 'timeout' : 'network',
        ),
      );
    }

    const { status, data } = err.response;
    const body = data?.error;
    if (status === 401 && !err.config?.url?.startsWith('/auth/')) onUnauthorized?.();

    return Promise.reject(
      new ApiError(body?.message ?? `Request failed (${status})`, status, body?.code ?? 'error', body?.details),
    );
  },
);

/** Readable message for any thrown value. */
export function errorMessage(err: unknown): string {
  if (err instanceof ApiError) return err.message;
  if (err instanceof Error) return err.message;
  return 'Something went wrong';
}
