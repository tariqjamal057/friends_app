import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Avatar,
  CreatorStatusBadge,
  EmptyState,
  ErrorState,
  FollowButton,
  PageHeader,
  Skeleton,
} from '@friend-live/ui';
import { usersApi } from '../api/resources';
import { useAuth } from '../auth/AuthContext';
import { useApi } from '../lib/useApi';
import { usePresence } from '../lib/presence';

export function FollowingPage() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { data, loading, error, refetch } = useApi(
    () => usersApi.following(user!.id),
    [user?.id],
  );
  const { subscribe, statusOf } = usePresence();

  useEffect(() => {
    if (data) subscribe(data.items.map((u) => u.id));
  }, [data, subscribe]);

  if (!user) return null;

  return (
    <div className="fl-page">
      <PageHeader title="Following" />
      {loading ? (
        <div className="fl-stack">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} height={64} />
          ))}
        </div>
      ) : error ? (
        <ErrorState message={error} retryLabel="Retry" onRetry={refetch} />
      ) : !data || data.items.length === 0 ? (
        <EmptyState
          title="You're not following anyone yet"
          description="Follow creators to see their latest streams here."
          actionLabel="Discover creators"
          onAction={() => navigate('/')}
        />
      ) : (
        <div className="fl-stack">
          {data.items.map((u) => (
            <div key={u.id} className="fl-card">
              <div className="fl-card__body fl-toolbar">
                <div className="fl-row" style={{ cursor: 'pointer' }} onClick={() => navigate(`/creator/${u.id}`)}>
                  <Avatar src={u.avatarUrl} alt={u.email ?? 'creator'} size={44} />
                  <div className="fl-stack" style={{ gap: 2 }}>
                    <strong>{u.email}</strong>
                    <CreatorStatusBadge status={statusOf(u.id)} compact />
                  </div>
                </div>
                <FollowButton following onToggle={() => usersApi.unfollow(u.id)} />
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
