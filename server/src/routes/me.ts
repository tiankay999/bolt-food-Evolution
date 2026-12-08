import { Router } from 'express';

import { authUser, requireAuth } from '../middleware/auth';
import { UserModel } from '../models';
import { ALLERGENS, type Allergen, type SavedAddress } from '../types/domain';
import { badRequest, unauthorized } from '../utils/httpError';
import { asObject, isFiniteNumber, onlyKeys } from '../utils/validate';

export const meRouter = Router();
meRouter.use(requireAuth);

const MAX_ADDRESSES = 10;

meRouter.get('/', async (req, res) => {
  const user = await UserModel.findById(authUser(req).id);
  if (!user) throw unauthorized('Account no longer exists');
  res.json({ user });
});

/** Profile edits: allergies (FR-5.3), student status (FR-6.3) and saved addresses with landmarks (FR-2.5). */
meRouter.patch('/', async (req, res) => {
  const body = asObject(req.body);
  onlyKeys(body, ['allergies', 'isStudent', 'savedAddresses']);

  const update: { allergies?: Allergen[]; isStudent?: boolean; savedAddresses?: SavedAddress[] } = {};
  if (body.allergies !== undefined) update.allergies = parseAllergies(body.allergies);
  if (body.isStudent !== undefined) {
    if (typeof body.isStudent !== 'boolean') throw badRequest('isStudent must be true or false');
    update.isStudent = body.isStudent;
  }
  if (body.savedAddresses !== undefined) update.savedAddresses = parseAddresses(body.savedAddresses);

  const user = await UserModel.findByIdAndUpdate(authUser(req).id, update, {
    returnDocument: 'after',
    runValidators: true,
  });
  if (!user) throw unauthorized('Account no longer exists');
  res.json({ user });
});

function parseAllergies(value: unknown): Allergen[] {
  if (!Array.isArray(value)) throw badRequest('allergies must be an array');
  const bad = value.filter((a) => !ALLERGENS.includes(a as Allergen));
  if (bad.length) {
    throw badRequest(`Unknown allergen(s): ${bad.join(', ')}`, { allowed: ALLERGENS });
  }
  return [...new Set(value as Allergen[])];
}

function parseAddresses(value: unknown): SavedAddress[] {
  if (!Array.isArray(value)) throw badRequest('savedAddresses must be an array');
  if (value.length > MAX_ADDRESSES) throw badRequest(`At most ${MAX_ADDRESSES} saved addresses`);

  return value.map((raw, i) => {
    const a = asObject(raw);
    const label = typeof a.label === 'string' ? a.label.trim() : '';
    if (!label || label.length > 60) throw badRequest(`savedAddresses[${i}].label is required (max 60 chars)`);
    if (!isFiniteNumber(a.lat) || a.lat < -90 || a.lat > 90) throw badRequest(`savedAddresses[${i}].lat is invalid`);
    if (!isFiniteNumber(a.lng) || a.lng < -180 || a.lng > 180) throw badRequest(`savedAddresses[${i}].lng is invalid`);
    if (a.landmark !== undefined && typeof a.landmark !== 'string') {
      throw badRequest(`savedAddresses[${i}].landmark must be text`);
    }
    const landmark = ((a.landmark as string | undefined) ?? '').trim();
    if (landmark.length > 200) throw badRequest(`savedAddresses[${i}].landmark is too long (max 200)`);
    return { label, lat: a.lat, lng: a.lng, landmark };
  });
}
