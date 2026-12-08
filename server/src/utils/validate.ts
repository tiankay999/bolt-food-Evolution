import type { SavedAddress } from '../types/domain';
import { badRequest } from './httpError';

/** Small hand-written validators: enough for our routes, no extra library. */

export function asObject(body: unknown): Record<string, unknown> {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    throw badRequest('Request body must be a JSON object');
  }
  return body as Record<string, unknown>;
}

export function onlyKeys(body: Record<string, unknown>, allowed: string[]) {
  const unknown = Object.keys(body).filter((k) => !allowed.includes(k));
  if (unknown.length) throw badRequest(`Unknown field(s): ${unknown.join(', ')}`);
}

export function requiredString(body: Record<string, unknown>, key: string, opts: { min?: number; max?: number } = {}) {
  const value = body[key];
  if (typeof value !== 'string' || !value.trim()) throw badRequest(`${key} is required`);
  return checkLength(key, value.trim(), opts);
}

export function optionalString(body: Record<string, unknown>, key: string, opts: { max?: number } = {}) {
  const value = body[key];
  if (value === undefined || value === null) return undefined;
  if (typeof value !== 'string') throw badRequest(`${key} must be a string`);
  return checkLength(key, value.trim(), opts);
}

function checkLength(key: string, value: string, { min, max }: { min?: number; max?: number }) {
  if (min !== undefined && value.length < min) throw badRequest(`${key} must be at least ${min} characters`);
  if (max !== undefined && value.length > max) throw badRequest(`${key} must be at most ${max} characters`);
  return value;
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function requiredEmail(body: Record<string, unknown>, key = 'email') {
  const value = requiredString(body, key, { max: 254 }).toLowerCase();
  if (!EMAIL.test(value)) throw badRequest(`${key} is not a valid email`);
  return value;
}

export function isFiniteNumber(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v);
}

/** An address with label, coordinates and optional landmark (FR-2.5). `path` names it in errors. */
export function parseAddress(raw: unknown, path = 'address'): SavedAddress {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) throw badRequest(`${path} must be an object`);
  const a = raw as Record<string, unknown>;
  const label = typeof a.label === 'string' ? a.label.trim() : '';
  if (!label || label.length > 60) throw badRequest(`${path}.label is required (max 60 chars)`);
  if (!isFiniteNumber(a.lat) || a.lat < -90 || a.lat > 90) throw badRequest(`${path}.lat is invalid`);
  if (!isFiniteNumber(a.lng) || a.lng < -180 || a.lng > 180) throw badRequest(`${path}.lng is invalid`);
  if (a.landmark !== undefined && typeof a.landmark !== 'string') throw badRequest(`${path}.landmark must be text`);
  const landmark = ((a.landmark as string | undefined) ?? '').trim();
  if (landmark.length > 200) throw badRequest(`${path}.landmark is too long (max 200)`);
  return { label, lat: a.lat, lng: a.lng, landmark };
}
