import { Link, useNavigate } from 'react-router-dom';
import { Badge, Button, EmptyState, ErrorState, PageHeader, Skeleton } from '@friend-live/ui';
import type { Room } from '@friend-live/contracts';
import { studioApi } from '../api/resources';
import { useApi } from '../lib/useApi';

export function StreamManagerPage() {
  const navigate = useNavigate();
  const { data, loading, error, refetch } = useApi<Room[]>(() => studioApi.streams());

  return (
    <div className="fl-page">
      <PageHeader title="Streams" />
      {loading ? (
        <Skeleton height={120} />
      ) : error ? (
        <ErrorState message={error} retryLabel="Retry" onRetry={refetch} />
      ) : !data || data.length === 0 ? (
        <EmptyState title="No streams yet" description="Go live to create your first stream." actionLabel="Go live" onAction={() => navigate('/go-live')} />
      ) : (
        <div className="fl-stack">
          {data.map((room) => (
            <div key={room.id} className="fl-card">
              <div className="fl-card__body fl-toolbar">
                <div className="fl-row" style={{ gap: 'var(--fl-space-3)', minWidth: 0 }}>
                  {room.status === 'live' ? (
                    <Badge variant="live">Live</Badge>
                  ) : room.status === 'paused' ? (
                    <Badge variant="neutral">Paused</Badge>
                  ) : (
                    <Badge variant="neutral">{room.status}</Badge>
                  )}
                  <div style={{ minWidth: 0 }}>
                    <strong>{room.title}</strong>
                    <div className="fl-muted fl-num" style={{ fontSize: 'var(--fl-font-xs)' }}>
                      {room.currentParticipants.toLocaleString()} viewers
                    </div>
                  </div>
                </div>
                {room.status === 'live' || room.status === 'paused' ? (
                  <Link to={`/live/${room.id}`}>
                    <Button size="sm">Open</Button>
                  </Link>
                ) : null}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
