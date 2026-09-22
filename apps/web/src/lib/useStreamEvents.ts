import { useEffect, useRef } from 'react';
import type { Room } from '@friend-live/contracts';
import { getLiveSocket } from './liveSocket';

/**
 * Subscribe to the global discovery channel. Every connected client hears
 * `stream:started` (with the serialized room) and `stream:ended`, so live
 * grids update in real time instead of waiting for a manual refresh.
 */
export function useStreamEvents(handlers: {
  onStarted?: (room: Room) => void;
  onEnded?: (roomId: string) => void;
  onPresenceUpdate?: (payload: { userId: string; status: string; roomId?: string | null }) => void;
}) {
  const ref = useRef(handlers);
  ref.current = handlers;

  useEffect(() => {
    const socket = getLiveSocket();
    const onStarted = (p: { room: Room | null }) => {
      if (p.room) ref.current.onStarted?.(p.room);
    };
    const onEnded = (p: { roomId: string }) => {
      ref.current.onEnded?.(p.roomId);
    };
    const onPresenceUpdate = (p: { userId: string; status: string; roomId?: string | null }) => {
      ref.current.onPresenceUpdate?.(p);
    };
    socket.on('stream:started', onStarted);
    socket.on('stream:ended', onEnded);
    socket.on('presence:update', onPresenceUpdate);
    return () => {
      socket.off('stream:started', onStarted);
      socket.off('stream:ended', onEnded);
      socket.off('presence:update', onPresenceUpdate);
    };
  }, []);
}
