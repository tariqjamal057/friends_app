import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import type { CreatorStatus } from '@friend-live/contracts';
import { useSocket } from './useSocket';

type PresenceMap = Record<string, CreatorStatus>;

interface PresenceContextValue {
  presence: PresenceMap;
  subscribe: (creatorIds: string[]) => void;
  statusOf: (userId: string) => CreatorStatus;
}

const PresenceContext = createContext<PresenceContextValue>({
  presence: {},
  subscribe: () => undefined,
  statusOf: () => 'offline',
});

interface PresenceJoinAck {
  ok: boolean;
  data?: { statuses: PresenceMap };
}

/**
 * Server truth wins: after a disconnect no presence:update arrived, so any
 * locally cached value can only be stale. (Redis is refreshed by a 30s
 * heartbeat; local values come from past events with no liveness guarantee.)
 */
function mergeStatuses(prev: PresenceMap, statuses: PresenceMap | undefined): PresenceMap {
  if (!statuses) return prev;
  return { ...prev, ...statuses };
}

export function PresenceProvider({ children }: { children: ReactNode }) {
  const socket = useSocket();
  const [presence, setPresence] = useState<PresenceMap>({});
  // Never reset on unmount: the shared socket persists for the app lifetime.
  const subscribed = useRef<Set<string>>(new Set());

  useEffect(() => {
    const onUpdate = (p: { userId: string; status: CreatorStatus }) => {
      setPresence((prev) => (prev[p.userId] === p.status ? prev : { ...prev, [p.userId]: p.status }));
    };
    socket.on('presence:update', onUpdate);
    return () => {
      socket.off('presence:update', onUpdate);
    };
  }, [socket]);

  // Re-subscribe after a reconnect: socket.io rooms live per connection, so
  // every blip previously dropped all per-creator subscriptions silently and
  // grid cards stopped reacting until a page refresh.
  useEffect(() => {
    const rejoin = () => {
      const ids = [...subscribed.current];
      if (ids.length === 0) return;
      socket.emit('presence:join', { creatorIds: ids }, (res: PresenceJoinAck) => {
        setPresence((prev) => mergeStatuses(prev, res?.data?.statuses));
      });
    };
    rejoin();
    socket.on('connect', rejoin);
    return () => {
      socket.off('connect', rejoin);
    };
  }, [socket]);

  function subscribe(creatorIds: string[]) {
    const newIds = creatorIds.filter((id) => id && !subscribed.current.has(id));
    if (newIds.length === 0) return;
    newIds.forEach((id) => subscribed.current.add(id));
    socket.emit('presence:join', { creatorIds: newIds }, (res: PresenceJoinAck) => {
      setPresence((prev) => mergeStatuses(prev, res?.data?.statuses));
    });
  }

  function statusOf(userId: string): CreatorStatus {
    return presence[userId] ?? 'offline';
  }

  return (
    <PresenceContext.Provider value={{ presence, subscribe, statusOf }}>
      {children}
    </PresenceContext.Provider>
  );
}

export function usePresence() {
  return useContext(PresenceContext);
}
