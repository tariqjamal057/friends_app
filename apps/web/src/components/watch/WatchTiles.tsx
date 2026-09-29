import { Eye } from 'lucide-react';
import { Avatar } from '@friend-live/ui';
import type { CreatorProfile, Room } from '@friend-live/contracts';
import { LiveRoomCard } from '../LiveRoomCard';

/** "1.9K" / "640" — the reference compresses counts past a thousand. */
export function compactCount(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return String(n);
}

export interface WatchRoomTileProps {
  room: Room;
  onClick: () => void;
}

/**
 * Rail tile for a live room. Renders as a static poster rather than a live
 * preview: a below-the-fold grid of these would open a WebRTC consumer per
 * tile, and the viewer is here to pick a room, not to watch it.
 */
export function WatchRoomTile({ room, onClick }: WatchRoomTileProps) {
  return (
    <button type="button" className="fl-watch__tile" onClick={onClick} title={room.title}>
      {/* The tile's own button owns the click, so the inner card stays inert
          rather than firing a second handler on the same gesture. */}
      <span className="fl-watch__tile-media">
        <LiveRoomCard room={room} compact static />
        <span className="fl-watch__tile-count">
          <Eye size={10} strokeWidth={2} aria-hidden="true" />
          {compactCount(room.currentParticipants)}
        </span>
      </span>
      <span className="fl-watch__tile-caption">
        {room.creator.displayName ?? room.creator.handle ?? 'Live room'}
      </span>
    </button>
  );
}

export interface WatchCreatorTileProps {
  creator: CreatorProfile;
  onClick: () => void;
}

/**
 * Rail tile for a creator. The recommendations endpoint returns creators, not
 * rooms, so this leads with the person and their live state rather than
 * borrowing a room thumbnail it does not have.
 */
export function WatchCreatorTile({ creator, onClick }: WatchCreatorTileProps) {
  const isLive = creator.presence === 'live';
  return (
    <button type="button" className="fl-watch__creator-tile" onClick={onClick}>
      <Avatar
        src={creator.avatarUrl}
        alt={creator.displayName}
        size={40}
        status={creator.verificationStatus === 'verified' ? 'verified' : isLive ? 'live' : 'none'}
      />
      <span className="fl-watch__creator-tile-copy">
        <span className="fl-watch__creator-tile-name">
          {isLive ? <span className="fl-watch__creator-tile-live" aria-label="Live now" /> : null}
          {creator.displayName}
        </span>
        <span className="fl-watch__creator-tile-meta">
          {compactCount(creator.followerCount)} followers
        </span>
      </span>
    </button>
  );
}
