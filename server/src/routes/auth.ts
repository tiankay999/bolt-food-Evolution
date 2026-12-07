import bcrypt from 'bcryptjs';
import { Router } from 'express';

import { UserModel } from '../models';
import { hashPassword, signToken, verifyPassword } from '../services/auth.service';
import { conflict, HttpError } from '../utils/httpError';
import { asObject, onlyKeys, optionalString, requiredEmail, requiredString } from '../utils/validate';

export const authRouter = Router();

// bcrypt only looks at the first 72 bytes of a password.
const PASSWORD_RULES = { min: 8, max: 72 };

// Compared against when the email doesn't exist, so a wrong email takes as long as a wrong password.
const DUMMY_HASH = bcrypt.hashSync('not-a-real-password', 10);

/** Public sign-up creates customer accounts only. Staff accounts are seeded. */
authRouter.post('/register', async (req, res) => {
  const body = asObject(req.body);
  onlyKeys(body, ['name', 'email', 'password', 'phone']);

  const name = requiredString(body, 'name', { max: 80 });
  const email = requiredEmail(body);
  const password = requiredString(body, 'password', PASSWORD_RULES);
  const phone = optionalString(body, 'phone', { max: 20 }) ?? '';

  if (await UserModel.exists({ email })) throw conflict('An account with this email already exists');

  const user = await UserModel.create({
    role: 'customer',
    name,
    email,
    phone,
    passwordHash: await hashPassword(password),
  });

  const token = signToken({ id: user.id, role: user.role });
  res.status(201).json({ token, user });
});

authRouter.post('/login', async (req, res) => {
  const body = asObject(req.body);
  const email = requiredEmail(body);
  const password = requiredString(body, 'password', { max: PASSWORD_RULES.max });

  const user = await UserModel.findOne({ email });
  const ok = await verifyPassword(password, user?.passwordHash ?? DUMMY_HASH);
  if (!user || !ok) throw new HttpError(401, 'Email or password is incorrect', 'invalid_credentials');

  const token = signToken({ id: user.id, role: user.role });
  res.json({ token, user });
});
