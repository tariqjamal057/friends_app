import { useEffect, useState } from 'react';
import { Avatar, Button, EmptyState, ErrorState, PageHeader, Skeleton } from '@friend-live/ui';
import { studioApi } from '../api/resources';
import { useApi } from '../lib/useApi';
import { useSocket } from '../lib/useSocket';

export function SessionsPage() {
  const socket = useSocket();
  const { data, loading, error, refetch } = useApi(() => studioApi.sessionRequests());
  const [actionId, setActionId] = useState<string | null>(null);

  useEffect(() => {
    const handler = () => refetch();
    socket.on('session:incoming', handler);
    socket.on('session:cancelled', handler);
    return () => {
      socket.off('session:incoming', handler);
      socket.off('session:cancelled', handler);
    };
  }, [socket, refetch]);

  async function respond(id: string, accept: boolean) {
    setActionId(id);
    try {
      await (accept ? studioApi.acceptSession(id) : studioApi.declineSession(id));
      refetch();
    } finally {
      setActionId(null);
    }
  }

  return (
    <div className="fl-page fl-page--md">
      <PageHeader title="Session requests" />
      {loading ? (
        <Skeleton height={200} />
      ) : error ? (
        <ErrorState message={error} retryLabel="Retry" onRetry={refetch} />
      ) : !data || data.length === 0 ? (
        <EmptyState title="No pending requests" description="Viewers can request private voice/video sessions." />
      ) : (
        <div className="fl-stack">
          {data.map((req) => (
            <div key={req.id} className="fl-card fl-toolbar" style={{ padding: 'var(--fl-space-3)' }}>
              <div className="fl-row">
                <Avatar src={req.viewer.avatarUrl} alt={req.viewer.email ?? 'viewer'} size={44} />
                <div>
                  <strong>{req.viewer.email ?? 'Viewer'}</strong>
                  <div className="fl-muted" style={{ fontSize: 'var(--fl-font-sm)' }}>
                    {req.type} · {req.ratePerMinTokens} tokens/min
                  </div>
                </div>
              </div>
              <div className="fl-row">
                <Button size="sm" loading={actionId === req.id} onClick={() => respond(req.id, true)}>
                  Accept
                </Button>
                <Button size="sm" variant="secondary" onClick={() => respond(req.id, false)}>
                  Decline
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
