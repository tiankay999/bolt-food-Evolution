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
    });
    restaurantIds.set(r.key, doc._id);
    branches += r.branches.length;

    await MenuItemModel.insertMany(r.menu.map((item) => ({ ...item, restaurantId: doc._id })));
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
