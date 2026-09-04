import { useState } from 'react';
import { Button } from './Button';
import { cn } from '../cn';

export interface FollowButtonProps {
  following: boolean;
  onToggle: (next: boolean) => Promise<void> | void;
  disabled?: boolean;
}

/** Optimistic follow/unfollow with rollback on failure. */
export function FollowButton({ following: initial, onToggle, disabled }: FollowButtonProps) {
  const [following, setFollowing] = useState(initial);
  const [busy, setBusy] = useState(false);

  async function handleClick() {
    const next = !following;
    setFollowing(next);
    setBusy(true);
    try {
      await onToggle(next);
    } catch {
      setFollowing(!next);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Button
      variant={following ? 'secondary' : 'primary'}
      size="sm"
      loading={busy}
      disabled={disabled}
      onClick={handleClick}
      className={cn(following && 'fl-follow-button--following')}
    >
      {following ? 'Following' : 'Follow'}
    </Button>
  );
}
