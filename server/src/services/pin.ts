import { randomInt } from 'crypto';

import bcrypt from 'bcryptjs';

/**
 * FR-3.1: a 4-digit delivery PIN per order. Shown to the customer once, stored only
 * as a bcrypt hash (NFR-S4). Checking it (single use) comes with proof of delivery.
 */
export function generatePin(): string {
  return String(randomInt(0, 10_000)).padStart(4, '0');
}

export function hashPin(pin: string): Promise<string> {
  return bcrypt.hash(pin, 10);
}

export function verifyPin(pin: string, hash: string): Promise<boolean> {
  return bcrypt.compare(pin, hash);
}
