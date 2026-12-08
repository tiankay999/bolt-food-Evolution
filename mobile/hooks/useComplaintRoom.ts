import { useEffect, useEffectEvent } from 'react';

import { getSocket } from '@/api/socket';
import type { ComplaintMessage } from '@/types/api';

/**
 * Joins complaint:<id> while the screen is open. New messages arrive live; any status change
 * (or a reconnect) asks the screen to re-fetch.
 */
export function useComplaintRoom(id: string | undefined, onUpdate: () => void, onMessage?: (m: ComplaintMessage) => void) {
  const update = useEffectEvent(onUpdate);
  const message = useEffectEvent((m: ComplaintMessage) => onMessage?.(m));

  useEffect(() => {
    if (!id) return;
    const socket = getSocket();
    let first = !socket.connected;
    const join = () => {
      socket.emit('complaint:join', id, () => undefined);
      if (!first) update();
      first = false;
    };
    const onU = (p: { complaintId: string }) => p.complaintId === id && update();
    const onM = (p: { complaintId: string; message: ComplaintMessage }) => p.complaintId === id && message(p.message);
    socket.on('complaint:update', onU);
    socket.on('complaint:message', onM);
    socket.on('connect', join);
    if (socket.connected) {
      socket.emit('complaint:join', id, () => undefined);
      first = false;
    }
    return () => {
      socket.off('complaint:update', onU);
      socket.off('complaint:message', onM);
      socket.off('connect', join);
      socket.emit('complaint:leave', id);
    };
  }, [id]);
}
