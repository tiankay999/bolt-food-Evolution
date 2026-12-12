import mongoose from 'mongoose';

import {
  ChatMessageModel,
  ComplaintModel,
  CourierModel,
  MenuItemModel,
  OrderModel,
  RestaurantModel,
  UserModel,
} from '../models';
import { hashPassword } from '../services/auth.service';
import { couriers, DEMO_PASSWORD, restaurants, users } from './data';
import { MENU_PHOTOS, RESTAURANT_PHOTOS } from './photos';

const RATING_OFFSETS = [0.2, -0.1, 0.1, 0, -0.2, 0.1, -0.3];

export interface SeedSummary {
  restaurants: number;
  branches: number;
  menuItems: number;
  couriers: number;
  users: number;
}

/**
 * Wipes ALL collections (including orders, complaints and chat) and inserts the demo data.
 * Expects mongoose to be connected already.
 */
export async function seedDatabase(): Promise<SeedSummary> {
  await Promise.all([
    ChatMessageModel.deleteMany({}),
    ComplaintModel.deleteMany({}),
    OrderModel.deleteMany({}),
    CourierModel.deleteMany({}),
    MenuItemModel.deleteMany({}),
    RestaurantModel.deleteMany({}),
    UserModel.deleteMany({}),
  ]);

  const passwordHash = await hashPassword(DEMO_PASSWORD);

  const restaurantIds = new Map<string, mongoose.Types.ObjectId>();
  let menuItems = 0;
  let branches = 0;

  for (const r of restaurants) {
    const doc = await RestaurantModel.create({
      name: r.name,
      cuisine: r.cuisine,
      rating: r.rating,
      branches: r.branches,
      prepHistoryMinutes: r.prepHistoryMinutes,
      photo: RESTAURANT_PHOTOS[r.key] ?? '',
    });
    restaurantIds.set(r.key, doc._id);
    branches += r.branches.length;

    await MenuItemModel.insertMany(
      r.menu.map((item, i) => ({
        ...item,
        photo: MENU_PHOTOS[item.name] ?? '',
        restaurantId: doc._id,
        // Plausible per-item ratings around the restaurant's rating.
        rating: Math.min(5, Math.max(3.5, Math.round((r.rating + RATING_OFFSETS[i % RATING_OFFSETS.length]) * 10) / 10)),
        ratingCount: 40 + ((i * 53 + r.name.length * 17) % 260),
      })),
    );
    menuItems += r.menu.length;
  }

  for (const u of users) {
    const { restaurantKey, ...fields } = u;
    const restaurantId = restaurantKey ? restaurantIds.get(restaurantKey) : undefined;
    if (restaurantKey && !restaurantId) throw new Error(`Unknown restaurant key ${restaurantKey}`);
    await UserModel.create({ ...fields, passwordHash, restaurantId });
  }

  for (const c of couriers) {
    const user = await UserModel.create({
      role: 'courier',
      name: c.fullName,
      email: c.email,
      phone: c.phone,
      passwordHash,
    });
    await CourierModel.create({
      userId: user._id,
      firstName: c.fullName.split(' ')[0],
      vehicleType: c.vehicleType,
      vehicleModel: c.vehicleModel,
      plate: c.plate,
      rating: c.rating,
      deliveries: c.deliveries,
      maskedPhone: c.maskedPhone,
      location: c.location,
    });
  }

  return {
    restaurants: restaurants.length,
    branches,
    menuItems,
    couriers: couriers.length,
    users: users.length + couriers.length,
  };
}
