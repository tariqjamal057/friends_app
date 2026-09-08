import { useRef } from 'react';
import type { Socket } from 'socket.io-client';
import { getLiveSocket } from './liveSocket';

/**
 * Shared authenticated Socket.io connection for creator-scoped events.
 * Thin alias over the app's single live socket so all studio surfaces
 * (shell, sessions, notifications, broadcast) share one connection whose
 * auth payload is resolved fresh on every connect/reconnect.
 */
export function useSocket(): Socket {
  const socketRef = useRef<Socket | null>(null);
  if (!socketRef.current) {
    socketRef.current = getLiveSocket();
  }
  return socketRef.current;
}
