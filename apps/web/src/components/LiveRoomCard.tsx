import { StreamCard } from '@friend-live/ui';
import type { Room } from '@friend-live/contracts';
import { useAuth } from '../auth/AuthContext';
import { useLivePreview } from '../lib/useLivePreview';

export function LiveRoomCard({ room, onClick }: { room: Room; onClick?: () => void }) {
  const { user } = useAuth();
  const isLive = room.status === 'live';
  const { videoRef } = useLivePreview(isLive && user ? room.id : null);

  return (
    <StreamCard
      room={room}
      onClick={onClick}
      media={
        isLive && user ? (
          <video
            ref={videoRef}
            autoPlay
            muted
            playsInline
            style={{ width: '100%', height: '100%', objectFit: 'cover' }}
          />
        ) : undefined
      }
    />
  );
}
