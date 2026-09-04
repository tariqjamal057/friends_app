import { useEffect, useRef } from 'react';
import type { Socket } from 'socket.io-client';
import { getLiveSocket } from './liveSocket';

/** Shared authenticated Socket.io connection for user-scoped events. */
export function useSocket(): Socket {
  const socketRef = useRef<Socket | null>(null);
  if (!socketRef.current) {
    socketRef.current = getLiveSocket();
  }
  useEffect(() => {
    return () => {
      // Keep the shared socket alive for the app lifetime.
    };
  }, []);
  return socketRef.current;
}
