import type { CreatorStatus } from '@friend-live/contracts';
import { Avatar, Badge, Button, CreatorStatusBadge, FollowButton } from '@friend-live/ui';

export interface CreatorProfileHeaderProps {
  displayName: string;
  handle: string;
  avatarUrl?: string | null;
  bannerUrl?: string | null;
  verified?: boolean;
  status: CreatorStatus;
  followerCount: number;
  followersText?: string;
  metaText?: string;
  isFollowing?: boolean;
  isLive?: boolean;
  liveRoomId?: string | null;  onWatchLive?: () => void;
  onShare: () => void;
  onMessage: (() => void) | undefined;
  onFollowToggle: (next: boolean) => void | Promise<void>;
  overflow?: React.ReactNode;
}

/**
 * CRE-01 hero card: banner, avatar with status dot, identity block and the
 * action row — mirrors the reference creator-profile hero.
 */
export function CreatorProfileHeader({
  displayName,
  handle,
  avatarUrl,
  bannerUrl,
  verified,
  status,
  followerCount,
  metaText,
  isFollowing,
  isLive,
  onWatchLive,
  onShare,
  onMessage,
  onFollowToggle,
  overflow,
}: CreatorProfileHeaderProps) {
  return (
    <section className="fl-creator-hero" aria-label={`${displayName} profile`}>
      <div className="fl-creator-hero__banner">
        {bannerUrl ? <img src={bannerUrl} alt="" /> : null}
      </div>
      <div className="fl-card__body">
        <div className="fl-row fl-creator-hero__identity">
          <Avatar
            src={avatarUrl}
            alt={displayName}
            size={84}
            status={status === 'live' ? 'live' : status !== 'offline' ? 'online' : 'none'}
          />
          <div className="fl-stack" style={{ gap: 2, flex: 1 }}>
            <div className="fl-row" style={{ gap: 'var(--fl-space-2)' }}>
              <h1 className="fl-creator-hero__name">{displayName}</h1>
              {verified ? <Badge variant="verified">Verified</Badge> : null}
            </div>
            <span className="fl-muted">@{handle}</span>
            <div className="fl-row" style={{ gap: 'var(--fl-space-2)' }}>
              <CreatorStatusBadge status={status} />
              <span className="fl-muted">{followerCount} followers</span>
              {metaText ? <span className="fl-muted">{metaText}</span> : null}
            </div>
          </div>
          <div className="fl-row fl-creator-hero__actions" style={{ gap: 'var(--fl-space-2)' }}>
            {isLive && onWatchLive ? <Button onClick={onWatchLive}>Watch live</Button> : null}
            <FollowButton following={Boolean(isFollowing)} onToggle={onFollowToggle} />
            {onMessage ? (
              <Button variant="secondary" size="sm" onClick={onMessage}>
                Message
              </Button>
            ) : null}
            <Button variant="secondary" size="sm" onClick={onShare}>
              Share
            </Button>
            {overflow}
          </div>
        </div>
      </div>
    </section>
  );
}

export function CreatorShareIconButton({ onClick }: { onClick: () => void }) {
  return (
    <Button variant="ghost" size="sm" onClick={onClick} aria-label="More actions">
      <span aria-hidden="true">···</span>
    </Button>
  );
}