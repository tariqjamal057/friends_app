import { useNavigate } from 'react-router-dom';
import { EmptyState, ErrorState, PageHeader, Skeleton } from '@friend-live/ui';
import { LiveRoomCard } from '../components/LiveRoomCard';
import { streamsApi } from '../api/resources';
import { useApi } from '../lib/useApi';
import { useStreamEvents } from '../lib/useStreamEvents';

export function LiveDirectoryPage() {
  const navigate = useNavigate();
  const { data, setData, loading, error, refetch } = useApi(() => streamsApi.live());

  // Real-time: a creator going live prepends their card; an ended stream
  // leaves the directory. No refresh needed.
  useStreamEvents({
    onStarted: (room) =>
      setData((prev) => (prev && prev.some((r) => r.id === room.id) ? prev : [room, ...(prev ?? [])])),
    onEnded: (roomId) => setData((prev) => (prev ? prev.filter((r) => r.id !== roomId) : prev)),
  });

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
