import bcrypt from 'bcryptjs';
import jwt, { type SignOptions } from 'jsonwebtoken';

import { env } from '../config/env';
import { ROLES, type Role } from '../types/domain';

const SALT_ROUNDS = 10;

export interface AuthUser {
  id: string;
  role: Role;
}

export function hashPassword(password: string) {
  return bcrypt.hash(password, SALT_ROUNDS);
}

export function verifyPassword(password: string, hash: string) {
  return bcrypt.compare(password, hash);
}

export function signToken(user: AuthUser) {
  if (!env.jwtSecret) throw new Error('JWT_SECRET is not set');
  const options: SignOptions = {
    subject: user.id,
    expiresIn: env.jwtExpiresIn as SignOptions['expiresIn'],
  };
  return jwt.sign({ role: user.role }, env.jwtSecret, options);
}

/** Returns the user in the token, or null if it is missing, expired or tampered with. */
export function verifyToken(token: string): AuthUser | null {
  if (!env.jwtSecret) return null;
  try {
    const payload = jwt.verify(token, env.jwtSecret);
    if (typeof payload === 'string' || !payload.sub) return null;
    const role = payload.role as Role;
    if (!ROLES.includes(role)) return null;
    return { id: payload.sub, role };
  } catch {
    return null;
  }
}
