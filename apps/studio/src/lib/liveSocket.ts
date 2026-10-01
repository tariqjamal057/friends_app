import { io, type Socket } from 'socket.io-client';
import { tokenStore } from '../api/client';
import type { ParticipantRoleMap } from '@friend-live/contracts';

const SOCKET_URL = import.meta.env.VITE_SOCKET_URL ?? '/';

export interface RoomSnapshot {
  roomStatus: string | null;
  creatorStatus: CreatorStatusLike | null;
  viewerCount: number;
  /**
   * Who is in the room and how their chat reads (creator / moderator / vip
   * / viewer). Lets a creator's chat tint bubbles by role without a second
   * round trip. Absent on older servers.
   */
  participants?: ParticipantRoleMap;
}

type CreatorStatusLike = 'offline' | 'online' | 'live' | 'private_group' | 'one_to_one';

let shared: Socket | null = null;

/**
 * Single authenticated Socket.io connection per app. The auth payload is
 * resolved on EVERY connect/reconnect attempt, so an access-token refresh
 * never strands the socket with a stale credential.
 */
export function getLiveSocket(): Socket {
  if (!shared) {
    shared = io(SOCKET_URL, {
      transports: ['websocket', 'polling'],
      auth: (cb) => cb({ token: tokenStore.getAccess() }),
    });
  }
  return shared;
}

/** Promise wrapper around an acked socket emit, with a hard timeout. */
export function emitAck<T = unknown>(
  socket: Socket,
  event: string,
  payload: unknown,
  timeoutMs = 8000,
): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`${event} timed out`)), timeoutMs);
    socket.emit(event, payload, (res: { ok: boolean; data?: T; error?: string }) => {
      clearTimeout(timer);
      if (res?.ok && res.data !== undefined) resolve(res.data as T);
      else reject(new Error(res?.error ?? `${event} failed`));
    });
  });
}

/**
 * Join a live room and resolve with its state snapshot
 * (`{ roomStatus, creatorStatus, viewerCount }`) once the server confirms.
 * Pass `since` (the newest chat message id already rendered) to replay
 * only the backlog the client missed.
 */
export function joinLiveRoom(
  roomId: string,
  since?: string,
  chatOnly = false,
): Promise<RoomSnapshot | { chatOnly: true }> {
  return emitAck<RoomSnapshot & { chatOnly?: true }>(getLiveSocket(), 'stream:join', {
    roomId,
    since,
    chatOnly,
  });
}

/**
 * Leave a live room and wait for the server ack, so navigating away or
 * unmounting can never drop the leave event (no ghost viewers).
 */
export async function leaveLiveRoom(roomId: string): Promise<void> {
  const socket = shared;
  if (!socket) return;
  try {
    await emitAck(socket, 'stream:leave', { roomId });
  } catch {
    // Best-effort: a lost leave is reconciled by the disconnect handler.
  }
}
