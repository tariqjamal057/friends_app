import { useNavigate, useParams } from 'react-router-dom';
import { Button, ErrorState, PageHeader, Skeleton } from '@friend-live/ui';
import { sessionsApi } from '../../api/resources';
import { useApi } from '../../lib/useApi';

export function SessionSummaryPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { data: session, loading, error, refetch } = useApi(() => sessionsApi.get(id!), [id]);

  function formatDuration(totalSeconds: number): string {
    const m = Math.floor(totalSeconds / 60);
    const s = totalSeconds % 60;
    return `${m}m ${s}s`;
  }

  if (loading) return <Skeleton height={200} />;
  if (error) return <ErrorState message={error} retryLabel="Retry" onRetry={refetch} />;
  if (!session) return <ErrorState message="Session not found." />;

  return (
    <div className="fl-page fl-page--xs">
      <div className="fl-card" style={{ padding: 'var(--fl-space-5)', textAlign: 'center' }}>
        <PageHeader title="Session ended" />
        <div className="fl-stack" style={{ marginTop: 'var(--fl-space-4)' }}>
          <div className="fl-toolbar">
            <span className="fl-muted">Duration</span>
            <strong>{formatDuration(session.durationSec)}</strong>
          </div>
          <div className="fl-toolbar">
            <span className="fl-muted">Rate</span>
            <strong>{session.ratePerMinTokens} tokens/min</strong>
          </div>
          <div className="fl-toolbar">
            <span className="fl-muted">Total billed</span>
            <strong>{session.totalTokens.toLocaleString()} tokens</strong>
          </div>
        </div>
        <Button block style={{ marginTop: 'var(--fl-space-4)' }} onClick={() => navigate('/')}>
          Back to home
        </Button>
      </div>
    </div>
  );
}
