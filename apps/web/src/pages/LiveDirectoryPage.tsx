import { useNavigate } from 'react-router-dom';
import { EmptyState, ErrorState, PageHeader, Skeleton } from '@friend-live/ui';
import { LiveRoomCard } from '../components/LiveRoomCard';
import { streamsApi } from '../api/resources';
import { useApi } from '../lib/useApi';

export function LiveDirectoryPage() {
  const navigate = useNavigate();
  const { data, loading, error, refetch } = useApi(() => streamsApi.live());

  return (
    <div className="fl-page">
      <PageHeader title="Live Directory" />
      {loading ? (
        <div className="fl-grid">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} height={200} />
          ))}
        </div>
      ) : error ? (
        <ErrorState message={error} retryLabel="Retry" onRetry={refetch} />
      ) : !data || data.length === 0 ? (
        <EmptyState title="No one is live" description="No public streams are live right now." />
      ) : (
        <div className="fl-grid">
          {data.map((room) => (
            <LiveRoomCard key={room.id} room={room} onClick={() => navigate(`/live/${room.id}`)} />
          ))}
        </div>
      )}
    </div>
  );
}
