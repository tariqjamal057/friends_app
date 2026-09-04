import { useParams } from 'react-router-dom';
import {
  Avatar,
  EmptyState,
  ErrorState,
  FollowButton,
  PageHeader,
  Skeleton,
} from '@friend-live/ui';
import { usersApi } from '../api/resources';
import { useApi } from '../lib/useApi';

export function ConnectionsPage({ list }: { list: 'followers' | 'following' }) {
  const { id } = useParams<{ id: string }>();
  const { data, loading, error, refetch } = useApi(
    () => (list === 'followers' ? usersApi.followers(id!) : usersApi.following(id!)),
    [id, list],
  );

  return (
    <div className="fl-page fl-page--md">
      <PageHeader title={<span style={{ textTransform: 'capitalize' }}>{list}</span>} />
      {loading ? (
        <Skeleton height={200} />
      ) : error ? (
        <ErrorState message={error} retryLabel="Retry" onRetry={refetch} />
      ) : !data || data.items.length === 0 ? (
        <EmptyState title={`No ${list}`} />
      ) : (
        <div className="fl-stack">
          {data.items.map((user) => (
            <div key={user.id} className="fl-card fl-toolbar" style={{ padding: 'var(--fl-space-3)' }}>
              <div className="fl-row">
                <Avatar src={user.avatarUrl} alt={user.email ?? 'user'} size={44} />
                <strong>{user.email ?? user.id}</strong>
              </div>
              <FollowButton following={false} onToggle={() => Promise.resolve()} />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function FollowersPage() {
  return <ConnectionsPage list="followers" />;
}

export function FollowingPageForUser() {
  return <ConnectionsPage list="following" />;
}
