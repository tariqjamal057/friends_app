import { useEffect, useMemo } from 'react';
import { StreamCard } from '@friend-live/ui';
import type { Room } from '@friend-live/contracts';
import { useAuth } from '../auth/AuthContext';
import { useLivePreview } from '../lib/useLivePreview';
import { usePresence } from '../lib/presence';

const STATUS_LABEL: Record<string, string> = {
  private_group: 'In private group',
  one_to_one: 'In a private call',
};

export function LiveRoomCard({
  room,
  onClick,
  compact = false,
}: {
  room: Room;
  onClick?: () => void;
  compact?: boolean;
}) {
  const { user } = useAuth();
  const { subscribe, statusOf } = usePresence();
  const creatorId = room.creatorId;

  // Track the creator's mode so the tile reacts to go-private/go-live live.
  useEffect(() => {
    if (creatorId) subscribe([creatorId]);
  }, [creatorId, subscribe]);

  const liveStatus = statusOf(creatorId);
  const isLive = room.status === 'live';
  const mediaAllowed = isLive && liveStatus === 'live';
  const { videoRef } = useLivePreview(mediaAllowed && user ? room.id : null);
  const busyLabel = useMemo(() => STATUS_LABEL[liveStatus] ?? null, [liveStatus]);

  return (
    <StreamCard
      room={room}
      compact={compact}
      onClick={onClick}
      media={
        mediaAllowed && user ? (
          <video
            ref={videoRef}
            autoPlay
            muted
            playsInline
            style={{ width: '100%', height: '100%', objectFit: 'cover' }}
          />
        ) : undefined
      }
      overlay={!mediaAllowed && busyLabel ? busyLabel : undefined}
    />
  );
}
