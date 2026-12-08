import { io, type Socket } from 'socket.io-client';

import { API_URL } from './config';
import { getToken } from './token';

/**
 * One Socket.IO connection for the whole app, authenticated with the same JWT as the API.
 * The token is read on every (re)connect, so a new sign-in is picked up automatically.
 */
let socket: Socket | null = null;

export function getSocket(): Socket {
  if (!socket) {
    socket = io(API_URL, {
      transports: ['websocket'],
      auth: (cb) => {
        getToken().then((token) => cb({ token: token ?? '' }));
      },
    });
  }
  return socket;
}

/** On sign-out: drop the connection so the next user gets their own. */
export function closeSocket() {
  socket?.disconnect();
  socket = null;
}
