import { useEffect, useRef } from 'react';
import { io, type Socket } from 'socket.io-client';
import { tokenStore } from '../api/client';

const SOCKET_URL = import.meta.env.VITE_SOCKET_URL ?? '/';

let sharedSocket: Socket | null = null;

function getSocket(): Socket {
  if (!sharedSocket) {
    sharedSocket = io(SOCKET_URL, {
      auth: { token: tokenStore.getAccess() },
      transports: ['websocket', 'polling'],
    });
  }
  return sharedSocket;
}

/** Shared authenticated Socket.io connection for creator-scoped events. */
export function useSocket(): Socket {
  const socketRef = useRef<Socket | null>(null);
  if (!socketRef.current) {
    socketRef.current = getSocket();
  }
  useEffect(() => {
    return () => {
      // Keep the shared socket alive for the app lifetime.
    };
  }, []);
  return socketRef.current;
}
