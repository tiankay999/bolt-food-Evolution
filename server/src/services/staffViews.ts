import { CourierModel, RestaurantModel, UserModel, type OrderDoc } from '../models';
import { notFound } from '../utils/httpError';
import { attemptsLeft, canMarkReady, canUploadProof, pinBlocked } from './delivery';
import { branchOf, courierPosition } from './lifecycle';

const firstName = (name?: string | null) => (name ?? 'Customer').split(' ')[0];

/**
 * What the courier sees for their assigned order. Never the PIN, and never the customer's
 * phone: the courier only gets the first name, address, landmark and (if shared) live GPS.
 */
export async function courierOrderView(order: OrderDoc, now = new Date()) {
  const [restaurant, customer, courier] = await Promise.all([
    RestaurantModel.findById(order.restaurantId),
    UserModel.findById(order.customerId).select('name'),
    order.courierId ? CourierModel.findById(order.courierId) : null,
  ]);
  if (!restaurant) throw notFound('Restaurant not found');
  const blocked = pinBlocked(order);
  const proof = canUploadProof(order);

  return {
    id: order.id,
    status: order.status,
    createdAt: order.createdAt,
    restaurant: { id: String(restaurant._id), name: restaurant.name },
    branch: branchOf(order, restaurant),
    customer: { firstName: firstName(customer?.name) },
    address: order.address,
    customerLocation: order.shareLiveLocation ? (order.customerLocation ?? null) : null,
    items: order.items.map((i) => ({ id: String(i._id), name: i.name, quantity: i.quantity })),
    specialInstructions: order.specialInstructions,
    tracking: order.tracking ?? null,
    courierLocation: courierPosition(order, now) ?? courier?.location ?? null,
    eta: order.eta,
    pin: {
      attemptsLeft: attemptsLeft(order),
      // "not_ready" isn't a lock: it just means the food isn't picked up yet.
      locked: blocked?.code === 'locked',
      used: !!order.pinUsedAt,
    },
    canPickUp: order.status === 'ready',
    canUploadProof: proof.allowed,
    deliveredWith: order.deliveredWith ?? null,
    deliveredAt: order.deliveredAt ?? null,
    cancelReason: order.cancelReason ?? null,
  };
}

/** What the kitchen sees: items with the checklist, and the customer's allergies up front (FR-5.3). */
export async function restaurantOrderView(order: OrderDoc) {
  const [customer, courier] = await Promise.all([
    UserModel.findById(order.customerId).select('name'),
    order.courierId ? CourierModel.findById(order.courierId).select('firstName vehicleModel plate') : null,
  ]);
  const ready = canMarkReady(order);

  return {
    id: order.id,
    code: order.id.slice(-4).toUpperCase(),
    status: order.status,
    createdAt: order.createdAt,
    customer: { firstName: firstName(customer?.name) },
    customerAllergies: order.customerAllergies,
    specialInstructions: order.specialInstructions,
    items: order.items.map((i) => ({
      id: String(i._id),
      name: i.name,
      quantity: i.quantity,
      customizations: i.customizations,
      allergens: i.allergens,
      specialInstructions: i.specialInstructions,
      checked: !!i.checked,
    })),
    predictedReadyAt: order.predictedReadyAt,
    readyAt: order.readyAt,
    courier: courier && {
      firstName: courier.firstName,
      vehicleModel: courier.vehicleModel,
      plate: courier.plate,
      arrivesAt: order.tracking?.leg === 'to_branch' ? order.tracking.endAt : null,
      atRestaurant: order.tracking?.leg === 'waiting',
    },
    markReady: { allowed: ready.allowed, reason: ready.allowed ? undefined : ready.reason },
  };
}
