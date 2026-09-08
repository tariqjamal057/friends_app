import type { ReactNode } from 'react';
import type { Room } from '@friend-live/contracts';
import { Badge } from './Badge';
import { Card } from './Card';

export interface StreamCardProps {
  room: Room;
  compact?: boolean;
  onClick?: () => void;
  /** Replaces the media area (e.g. a live <video> preview). */
  media?: ReactNode;
  /** Status text shown over the media area instead of the live badge. */
  overlay?: string;
}

export function StreamCard({ room, compact = false, onClick, media, overlay }: StreamCardProps) {
  const isLive = room.status === 'live' || room.status === 'paused';
  const isPaused = room.status === 'paused';
  return (
    <Card className="fl-stream-card" onClick={onClick}>
      <div className="fl-stream-card__media fl-live-shell" style={{ aspectRatio: compact ? '16/9' : '1 / 1' }}>
        {media ? (
          media
        ) : room.creator.avatarUrl ? (
          <img
            src={room.creator.avatarUrl}
            alt={room.creator.displayName ?? ''}
            style={{ width: '100%', height: '100%', objectFit: 'cover' }}
          />
        ) : (
          <span style={{ color: 'var(--fl-neutral-500)' }}>{isLive ? 'Streaming' : 'Offline'}</span>
        )}
        {overlay ? (
          <div className="fl-live-shell__overlay">
            <Badge variant="neutral">{overlay}</Badge>
          </div>
        ) : isLive ? (
          <div className="fl-live-shell__overlay">
            <Badge variant={isPaused ? 'neutral' : 'live'}>{isPaused ? 'Paused' : 'Live'}</Badge>
          </div>
        ) : null}
      </div>
    </Card>
  );
}
