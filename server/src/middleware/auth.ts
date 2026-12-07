import type { NextFunction, Request, Response } from 'express';

import { verifyToken, type AuthUser } from '../services/auth.service';
import type { Role } from '../types/domain';
import { forbidden, unauthorized } from '../utils/httpError';

/** Requires a valid `Authorization: Bearer <jwt>` header and sets req.user. */
export function requireAuth(req: Request, _res: Response, next: NextFunction) {
  const header = req.headers.authorization ?? '';
  const [scheme, token] = header.split(' ');
  if (scheme !== 'Bearer' || !token) return next(unauthorized());

  const user = verifyToken(token);
  if (!user) return next(unauthorized('Session expired or invalid. Please sign in again.'));

  req.user = user;
  next();
}

/** Use after requireAuth. Allows only the listed roles. */
export function requireRole(...roles: Role[]) {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!req.user) return next(unauthorized());
    if (!roles.includes(req.user.role)) return next(forbidden());
    next();
  };
}

/** The signed-in user. Only call in handlers behind requireAuth. */
export function authUser(req: Request): AuthUser {
  if (!req.user) throw unauthorized();
  return req.user;
}
