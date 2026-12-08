import mongoose from 'mongoose';

import { ComplaintModel, CourierModel, OrderModel, RestaurantModel, type OrderDoc } from '../models';
import { canComplain } from './complaints';
import { notFound } from '../utils/httpError';
import { branchOf, courierPosition, lateMinutes } from './lifecycle';
import { branchChangeState, canCancelFree, canChangeAddress, canChat, type RuleResult } from './orderRules';

const complainJson = (r: { allowed: boolean; reason?: string; deadline?: Date }) => ({
  allowed: r.allowed,
  reason: r.reason,
  deadline: r.deadline?.toISOString(),
});
const ruleJson = (r: RuleResult) => ({ allowed: r.allowed, reason: r.reason, unlocksAt: r.unlocksAt?.toISOString() });

/**
 * Everything the "Your order" screen needs in one response. Rule results come from the
 * same functions the endpoints enforce, so the app never guesses (fix #3).
 */
export async function orderView(order: OrderDoc, now = new Date()) {
  const [restaurant, courier, complaint] = await Promise.all([
    RestaurantModel.findById(order.restaurantId),
    order.courierId ? CourierModel.findById(order.courierId) : null,
    ComplaintModel.findOne({ orderId: order._id }).sort({ createdAt: -1 }).select('_id status'),
  ]);
  if (!restaurant) throw notFound('Restaurant not found');

  const branch = branchOf(order, restaurant);
  const courierLocation = courier ? courierPosition(order, now) ?? courier.location : null;
  const change = order.branchChange;
  const changeState = branchChangeState(change, now);
  const toBranch = change ? restaurant.branches.find((b) => String(b._id) === String(change.toBranchId)) : null;

  return {
    ...order.toJSON(),
    restaurant: { id: String(restaurant._id), name: restaurant.name, cuisine: restaurant.cuisine, photo: restaurant.photo },
    branch,
    // Public profile only: the real phone number never leaves the server (NFR-S3).
    courier: courier && {
      id: String(courier._id),
      firstName: courier.firstName,
      photo: courier.photo,
      rating: courier.rating,
      deliveries: courier.deliveries,
      vehicleType: courier.vehicleType,
      vehicleModel: courier.vehicleModel,
      plate: courier.plate,
      maskedPhone: courier.maskedPhone,
    },
    courierLocation: courierLocation && { lat: courierLocation.lat, lng: courierLocation.lng },
    lateMinutes: lateMinutes(order),
    branchChange:
      changeState === 'pending' && change && toBranch
        ? {
            status: 'pending',
            toBranch: { id: String(toBranch._id), name: toBranch.name, lat: toBranch.lat, lng: toBranch.lng },
            newEta: change.newEta.toISOString(),
            expiresAt: change.expiresAt.toISOString(),
            secondsLeft: Math.max(0, Math.ceil((change.expiresAt.getTime() - now.getTime()) / 1000)),
          }
        : null,
    rules: {
      freeCancel: ruleJson(canCancelFree(order, now)),
      changeAddress: ruleJson(canChangeAddress(order, courierLocation)),
      chatRestaurant: ruleJson(canChat(order, 'restaurant')),
      chatCourier: ruleJson(canChat(order, 'courier')),
      complain: complainJson(canComplain(order, now)),
    },
    /** The latest report on this order, so the app can link to it instead of a new one. */
    complaint: complaint && { id: String(complaint._id), status: complaint.status },
    serverTime: now.toISOString(),
  };
}

/**
 * Load → change → save, retrying if the simulator saved the same order in between
 * (optimistic concurrency). `change` may throw an HttpError to refuse.
 */
export async function mutateOrder(
  filter: Record<string, unknown>,
  change: (order: OrderDoc, now: Date) => Promise<void> | void,
): Promise<OrderDoc> {
  for (let attempt = 0; ; attempt++) {
    const order = await OrderModel.findOne(filter);
    if (!order) throw notFound('Order not found');
    const now = new Date();
    await change(order, now);
    try {
      await order.save();
      return order;
    } catch (err) {
      if (err instanceof mongoose.Error.VersionError && attempt < 2) continue;
      throw err;
    }
  }
}
