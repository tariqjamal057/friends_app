import type { CreatorProfile } from '@friend-live/contracts';
import { Avatar } from './Avatar';
import { Badge } from './Badge';
import { Card } from './Card';
import { FollowButton } from './FollowButton';

export interface CreatorCardProps {
  creator: CreatorProfile;
  onFollowToggle: (next: boolean) => Promise<void> | void;
  onClick?: () => void;
}

export function CreatorCard({ creator, onFollowToggle, onClick }: CreatorCardProps) {
  return (
    <Card className="fl-creator-card" onClick={onClick}>
      <div className="fl-card__body fl-row" style={{ justifyContent: 'space-between' }}>
        <div className="fl-row">
          <Avatar
            src={creator.avatarUrl}
            alt={creator.displayName}
            size={48}
            status={creator.verificationStatus === 'verified' ? 'verified' : 'none'}
          />
          <div className="fl-stack" style={{ gap: 2 }}>
            <div className="fl-row" style={{ gap: 'var(--fl-space-2)' }}>
              <strong>{creator.displayName}</strong>
              {creator.verificationStatus === 'verified' ? (
                <Badge variant="verified">Verified</Badge>
              ) : null}
            </div>
            <span style={{ fontSize: 'var(--fl-font-sm)', color: 'var(--fl-neutral-500)' }}>
              @{creator.handle} · {creator.followerCount} followers
            </span>
          </div>
        </div>
        <FollowButton following={creator.isFollowing ?? false} onToggle={onFollowToggle} />
      </div>
    </Card>
  );
}
