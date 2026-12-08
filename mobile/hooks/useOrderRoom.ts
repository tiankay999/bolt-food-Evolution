import { useEffect, useEffectEvent } from 'react';

import { getSocket } from '@/api/socket';
import type { ChatMessage, ChatThread } from '@/types/api';
import type { LatLng } from '@/types/domain';

export interface OrderRoomHandlers {
  /** Something changed on the server (or we just (re)connected): re-fetch the order. */
  onUpdate?: (type: string) => void;
  onEta?: (eta: string, lateMinutes: number) => void;
  onCourier?: (location: LatLng) => void;
  onChat?: (thread: ChatThread, message: ChatMessage) => void;
  /** FR-2.4: the customer's live GPS (null when they stop sharing). */
  onCustomerLocation?: (location: LatLng | null) => void;
}

/**
 * Joins the room order:<id> while the screen is mounted and forwards its events.
 * Rejoins after a reconnect, and asks for a re-fetch then, since events may have been missed.
 */
export function useOrderRoom(orderId: string | undefined, handlers: OrderRoomHandlers) {
  const onEvent = useEffectEvent((event: string, payload: Record<string, unknown>) => {
    if (payload.orderId !== orderId) return;
    switch (event) {
      case 'order:update':
        handlers.onUpdate?.(String(payload.type));
        break;
      case 'order:eta':
        if (typeof payload.eta === 'string') handlers.onEta?.(payload.eta, Number(payload.lateMinutes) || 0);
        break;
      case 'order:courier':
        handlers.onCourier?.(payload.location as LatLng);
        break;
      case 'order:customer-location':
        handlers.onCustomerLocation?.((payload.location as LatLng | null) ?? null);
        break;
      case 'chat:message':
        handlers.onChat?.(payload.thread as ChatThread, payload.message as ChatMessage);
        break;
    }
  });
  const onReconnect = useEffectEvent(() => handlers.onUpdate?.('reconnected'));

  useEffect(() => {
    if (!orderId) return;
    const socket = getSocket();
    let firstConnect = !socket.connected;

    const join = () => {
      socket.emit('order:join', orderId, () => undefined);
      if (!firstConnect) onReconnect();
      firstConnect = false;
    };
    const events = ['order:update', 'order:eta', 'order:courier', 'order:customer-location', 'chat:message'] as const;
    const listeners = events.map((e) => [e, (p: Record<string, unknown>) => onEvent(e, p)] as const);

    for (const [e, fn] of listeners) socket.on(e, fn);
    socket.on('connect', join);
    if (socket.connected) {
      socket.emit('order:join', orderId, () => undefined);
      firstConnect = false;
    }

    return () => {
      for (const [e, fn] of listeners) socket.off(e, fn);
      socket.off('connect', join);
      socket.emit('order:leave', orderId);
    };
  }, [orderId]);
}
