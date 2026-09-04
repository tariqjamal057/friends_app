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

export function PresenceProvider({ children }: { children: ReactNode }) {
  const socket = useSocket();
  const [presence, setPresence] = useState<PresenceMap>({});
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

  function subscribe(creatorIds: string[]) {
    const newIds = creatorIds.filter((id) => id && !subscribed.current.has(id));
    if (newIds.length === 0) return;
    newIds.forEach((id) => subscribed.current.add(id));
    socket.emit('presence:join', { creatorIds: newIds });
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
