import type { Server as HttpServer } from 'http';
import { isValidObjectId } from 'mongoose';
import { Server, type Socket } from 'socket.io';

import { CourierModel, OrderModel, UserModel } from '../models';
import { verifyToken, type AuthUser } from '../services/auth.service';
import { orderRole, parseThread, sendMessage } from '../services/chat';
import { attachRealtime, courierRoom, orderRoom, restaurantRoom } from '../services/realtime';
import { HttpError } from '../utils/httpError';

/**
 * Socket.IO: every connection must carry a valid JWT in `auth.token`.
 * Clients join `order:<id>` rooms only for orders they take part in.
 *
 * Client → server
 *   order:join  (orderId, ack)            ack({ ok }) or ack({ error })
 *   order:leave (orderId)
 * Restaurant staff also join restaurant:<id> and couriers courier:<id> automatically,
 * and get order:update there for every order of theirs.
 *   chat:send   ({ orderId, thread, text }, ack)
 * Server → client (room order:<id>)
 *   order:update  { orderId, type, status }  → re-fetch GET /orders/:id
 *   order:eta     { orderId, eta, lateMinutes }
 *   order:courier { orderId, location }
 *   order:customer-location { orderId, location }
 *   chat:message  { orderId, thread, message }
 */

type Ack = (res: { ok: true; [k: string]: unknown } | { error: string }) => void;

const userOf = (socket: Socket) => socket.data.user as AuthUser;

function safeAck(ack: unknown): Ack {
  return typeof ack === 'function' ? (ack as Ack) : () => undefined;
}

function errorText(err: unknown) {
  if (err instanceof HttpError) return err.message;
  console.error('Socket handler failed:', err);
  return 'Something went wrong';
}

async function joinStaffRoom(socket: Socket) {
  try {
    const user = userOf(socket);
    if (user.role === 'restaurant') {
      const staff = await UserModel.findById(user.id).select('restaurantId');
      if (staff?.restaurantId) await socket.join(restaurantRoom(String(staff.restaurantId)));
    } else if (user.role === 'courier') {
      const courier = await CourierModel.findOne({ userId: user.id }).select('_id');
      if (courier) await socket.join(courierRoom(String(courier._id)));
    }
  } catch (err) {
    console.error('Socket: could not join staff room:', err);
  }
}

export function createSocketServer(http: HttpServer) {
  const io = new Server(http, { cors: { origin: '*' } });

  io.use((socket, next) => {
    const token = (socket.handshake.auth as { token?: unknown })?.token;
    const user = typeof token === 'string' ? verifyToken(token) : null;
    if (!user) return next(new Error('unauthorized'));
    socket.data.user = user;
    next();
  });

  io.on('connection', (socket) => {
    void joinStaffRoom(socket);

    socket.on('order:join', async (orderId: unknown, rawAck: unknown) => {
      const ack = safeAck(rawAck);
      try {
        if (typeof orderId !== 'string' || !isValidObjectId(orderId)) return ack({ error: 'Order not found' });
        const order = await OrderModel.findById(orderId);
        if (!order || !(await orderRole(order, userOf(socket)))) return ack({ error: 'Order not found' });
        await socket.join(orderRoom(orderId));
        ack({ ok: true });
      } catch (err) {
        ack({ error: errorText(err) });
      }
    });

    socket.on('order:leave', (orderId: unknown) => {
      if (typeof orderId === 'string') void socket.leave(orderRoom(orderId));
    });

    socket.on('chat:send', async (payload: unknown, rawAck: unknown) => {
      const ack = safeAck(rawAck);
      try {
        const { orderId, thread, text } = (payload ?? {}) as Record<string, unknown>;
        if (typeof orderId !== 'string' || !isValidObjectId(orderId)) return ack({ error: 'Order not found' });
        const order = await OrderModel.findById(orderId);
        if (!order) return ack({ error: 'Order not found' });
        const message = await sendMessage(order, parseThread(thread), userOf(socket), text);
        ack({ ok: true, message: message.toJSON() });
      } catch (err) {
        ack({ error: errorText(err) });
      }
    });
  });

  attachRealtime(io);
  return io;
}
