import { useNavigate, useParams } from 'react-router-dom';
import { EmptyState, ErrorState, PageHeader, Skeleton } from '@friend-live/ui';
import { LiveRoomCard } from '../components/LiveRoomCard';
import { streamsApi, usersApi } from '../api/resources';
import { useApi } from '../lib/useApi';

export function PastLivesPage() {
  const { handle } = useParams<{ handle: string }>();
  const navigate = useNavigate();
  const { data: creator } = useApi(() => usersApi.creatorByHandle(handle!), [handle]);
  const { data, loading, error, refetch } = useApi(
    () => (creator ? streamsApi.pastLives(creator.userId) : Promise.resolve([])),
    [creator],
  );

  if (!creator) return <Skeleton height={200} />;
  if (loading) return <Skeleton height={200} />;
  if (error) return <ErrorState message={error} retryLabel="Retry" onRetry={refetch} />;
  if (!data || data.length === 0) return <EmptyState title="No past lives" description="This creator hasn't streamed yet." />;

  return (
    <div className="fl-page">
      <PageHeader title="Past lives" />
      <div className="fl-grid">
        {data.map((room) => (
          <LiveRoomCard key={room.id} room={room} onClick={() => navigate(`/live/${room.id}`)} />
        ))}
      </div>
    </div>
  );
}
