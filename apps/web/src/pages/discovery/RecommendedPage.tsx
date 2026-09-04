import { useNavigate } from 'react-router-dom';
import {
  CreatorCard,
  EmptyState,
  ErrorState,
  PageHeader,
  Skeleton,
  StreamCard,
} from '@friend-live/ui';
import type { Room } from '@friend-live/contracts';
import { discoveryApi } from '../../api/resources';
import { useApi } from '../../lib/useApi';

export function RecommendedPage() {
  const navigate = useNavigate();
  const rooms = useApi(() => discoveryApi.recommendations());
  const creators = useApi(() => discoveryApi.recommendedCreators());

  return (
    <div className="fl-page fl-page--lg">
      <PageHeader title="Recommended" subtitle="Picked for you from who you follow and what you watch." />
      {rooms.loading ? (
        <Skeleton height={180} />
      ) : rooms.error ? (
        <ErrorState message={rooms.error} retryLabel="Retry" onRetry={rooms.refetch} />
      ) : (rooms.data?.items.length ?? 0) === 0 ? (
        <EmptyState title="No live recommendations" description="When creators you might like go live, they will appear here." />
      ) : (
        <>
          <h2 style={{ fontSize: 'var(--fl-font-lg)' }}>Live for you</h2>
          <div className="fl-grid">
            {rooms.data!.items.map((room: Room) => (
              <StreamCard key={room.id} room={room} onClick={() => navigate(`/live/${room.id}`)} />
            ))}
          </div>
        </>
      )}

      {creators.loading ? (
        <Skeleton height={120} />
      ) : creators.error ? (
        <ErrorState message={creators.error} retryLabel="Retry" onRetry={creators.refetch} />
      ) : (creators.data?.items.length ?? 0) > 0 ? (
        <>
          <h2 style={{ fontSize: 'var(--fl-font-lg)' }}>Creators to follow</h2>
          <div className="fl-grid">
            {creators.data!.items.map((c) => (
              <CreatorCard
                key={c.userId}
                creator={c}
                onClick={() => navigate(`/creator/${c.handle}`)}
                onFollowToggle={() => undefined}
              />
            ))}
          </div>
        </>
      ) : null}
    </div>
  );
}
