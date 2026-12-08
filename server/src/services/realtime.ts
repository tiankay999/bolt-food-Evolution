import type { Server } from 'socket.io';

/**
 * Thin wrapper so services can emit without knowing about Socket.IO.
 * Until sockets are attached (e.g. in unit tests) emits are no-ops.
 */
let io: Server | null = null;

export function attachRealtime(server: Server | null) {
  io = server;
}

export const orderRoom = (orderId: string) => `order:${orderId}`;
/** Restaurant staff: every order of their restaurant. */
export const restaurantRoom = (restaurantId: string) => `restaurant:${restaurantId}`;
/** A courier: the orders assigned to them. */
export const courierRoom = (courierId: string) => `courier:${courierId}`;

/** Customer and agents on one complaint (FR-4). */
export const complaintRoom = (complaintId: string) => `complaint:${complaintId}`;
/** Every agent: the escalated queue. */
export const agentsRoom = 'agents';

export function emitToRoom(room: string, event: string, payload: Record<string, unknown>) {
  io?.to(room).emit(event, payload);
}

export function emitToOrder(orderId: string, event: string, payload: Record<string, unknown>) {
  io?.to(orderRoom(orderId)).emit(event, { orderId, ...payload });
}
