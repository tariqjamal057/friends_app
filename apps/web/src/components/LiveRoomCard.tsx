import { useEffect, useMemo } from 'react';
import { StreamCard, VideoSurface } from '@friend-live/ui';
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
  static: posterOnly = false,
}: {
  room: Room;
  onClick?: () => void;
  compact?: boolean;
  /**
   * Render the poster only, never opening a mediasoup consumer. Each preview
   * is a full recv transport, so a below-the-fold grid of live cards would
   * hold a dozen of them open behind the room the viewer is actually in.
   */
  static?: boolean;
}) {
  const { user } = useAuth();
  const { subscribe, presence } = usePresence();
  const creatorId = room.creatorId;

  // Track the creator's mode so the tile reacts to go-private/go-live live.
  useEffect(() => {
    if (creatorId) subscribe([creatorId]);
  }, [creatorId, subscribe]);

  // Live socket status first; the API payload's presence (truth at fetch
  // time) fills the gap until the presence:join ack hydrates the map, so a
  // card mounting mid-encoder-engagement never renders as plain "LIVE".
  const liveStatus = presence[creatorId] ?? room.creator.presence ?? 'offline';
  const isLive = room.status === 'live';
  const mediaAllowed = isLive && liveStatus === 'live';
  const { stream } = useLivePreview(mediaAllowed && user && !posterOnly ? room.id : null);
  const busyLabel = useMemo(() => STATUS_LABEL[liveStatus] ?? null, [liveStatus]);

  return (
    <StreamCard
      room={room}
      compact={compact}
      onClick={onClick}
      media={
        mediaAllowed && user ? (
          <VideoSurface
            stream={stream}
            autoPlay
            muted
            style={{ width: '100%', height: '100%', objectFit: 'cover' }}
          />
        ) : undefined
      }
      overlay={!mediaAllowed && busyLabel ? busyLabel : undefined}
    />
  );
}
