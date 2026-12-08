import { useEffect, useEffectEvent } from 'react';

import { getSocket } from '@/api/socket';

/**
 * Listens to one Socket.IO event for as long as the screen is mounted.
 * Staff screens use it for `order:update` on their restaurant/courier room.
 * `onReconnect` runs after the socket comes back, since events may have been missed.
 */
export function useSocketEvent<T>(event: string, handler: (payload: T) => void, onReconnect?: () => void) {
  const onEvent = useEffectEvent(handler);
  const reconnected = useEffectEvent(() => onReconnect?.());

  useEffect(() => {
    const socket = getSocket();
    let first = !socket.connected;
    const listener = (p: T) => onEvent(p);
    const connect = () => {
      if (!first) reconnected();
      first = false;
    };
    socket.on(event, listener);
    socket.on('connect', connect);
    return () => {
      socket.off(event, listener);
      socket.off('connect', connect);
    };
  }, [event]);
}
