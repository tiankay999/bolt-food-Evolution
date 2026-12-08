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

export function emitToOrder(orderId: string, event: string, payload: Record<string, unknown>) {
  io?.to(orderRoom(orderId)).emit(event, { orderId, ...payload });
}
