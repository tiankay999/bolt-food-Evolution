import { Router } from 'express';

import { authUser, requireAuth, requireRole } from '../middleware/auth';
import { CourierModel, OrderModel, UserModel } from '../models';
import { courierOrderView, restaurantOrderView } from '../services/staffViews';
import { forbidden } from '../utils/httpError';

/** GET /courier/orders/current: the courier's assigned order (or null), plus their own profile. */
export const courierRouter = Router();
courierRouter.use(requireAuth, requireRole('courier'));

courierRouter.get('/orders/current', async (req, res) => {
  const courier = await CourierModel.findOne({ userId: authUser(req).id });
  if (!courier) throw forbidden('No courier profile for this account.');
  const active = await OrderModel.findOne({
    courierId: courier._id,
    status: { $in: ['placed', 'accepted', 'preparing', 'ready', 'picked_up', 'arriving'] },
  }).sort({ courierAssignedAt: -1 });
  // Just delivered: keep showing it for 10 minutes as a confirmation.
  const recent = active
    ? null
    : await OrderModel.findOne({
        courierId: courier._id,
        status: 'delivered',
        deliveredAt: { $gte: new Date(Date.now() - 10 * 60_000) },
      }).sort({ deliveredAt: -1 });
  const order = active ?? recent;
  res.json({
    courier: { id: String(courier._id), firstName: courier.firstName, vehicleModel: courier.vehicleModel, plate: courier.plate },
    order: order ? await courierOrderView(order) : null,
  });
});

/** GET /restaurant/orders: this restaurant's kitchen queue (placed → ready). */
export const restaurantRouter = Router();
restaurantRouter.use(requireAuth, requireRole('restaurant'));

restaurantRouter.get('/orders', async (req, res) => {
  const staff = await UserModel.findById(authUser(req).id).select('restaurantId');
  if (!staff?.restaurantId) throw forbidden('This account is not linked to a restaurant.');
  const orders = await OrderModel.find({
    restaurantId: staff.restaurantId,
    status: { $in: ['placed', 'accepted', 'preparing', 'ready'] },
  })
    .sort({ createdAt: 1 })
    .limit(50);
  res.json({ orders: await Promise.all(orders.map((o) => restaurantOrderView(o))) });
});
