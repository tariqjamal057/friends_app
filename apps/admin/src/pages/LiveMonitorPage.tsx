import { useState } from 'react';
import { Badge, Button, ConfirmationDialog, EmptyState, ErrorState, Input, PageHeader, Skeleton, useToast } from '@friend-live/ui';
import { adminApi, type AdminLiveStreamRow } from '../api/resources';
import { useApi } from '../lib/useApi';

export function LiveMonitorPage() {
  const { toast } = useToast();
  const { data, loading, error, refetch } = useApi(() => adminApi.liveStreams());
  const [stopping, setStopping] = useState<AdminLiveStreamRow | null>(null);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);

  const stop = async () => {
    if (!stopping) return;
    setBusy(true);
    try {
      await adminApi.stopStream(stopping.id, reason.trim() || undefined);
      toast('Stream stopped and viewers notified.', 'success');
      setStopping(null);
      setReason('');
      refetch();
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Could not stop stream.', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fl-page fl-page--lg">
      <div className="fl-toolbar">
        <PageHeader title="Live monitor" subtitle="Every room streaming right now." />
        <Button variant="ghost" size="sm" onClick={refetch}>
          Refresh
        </Button>
      </div>

      {loading ? (
        <Skeleton height={280} />
      ) : error ? (
        <ErrorState message={error} retryLabel="Retry" onRetry={refetch} />
      ) : !data || data.length === 0 ? (
        <EmptyState title="No live streams" description="Nothing is streaming at the moment." />
      ) : (
        <div className="fl-table-wrap">
          <table className="fl-table">
            <thead>
              <tr>
                <th>Room</th>
                <th>Creator</th>
                <th>Type</th>
                <th>Status</th>
                <th>Viewers</th>
                <th>Started</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {data.map((r) => (
                <tr key={r.id}>
                  <td data-label="Room">{r.title}</td>
                  <td data-label="Creator">@{r.creator.handle ?? r.creator.displayName}</td>
                  <td data-label="Type">{r.type.replace('_', ' ')}</td>
                  <td data-label="Status">
                    <Badge variant={r.status === 'live' ? 'live' : 'neutral'}>{r.status}</Badge>
                  </td>
                  <td data-label="Viewers">{r.viewers}</td>
                  <td data-label="Started">{r.startedAt ? new Date(r.startedAt).toLocaleTimeString() : '—'}</td>
                  <td data-label="Actions">
                    <Button size="sm" variant="danger" onClick={() => setStopping(r)}>
                      Emergency stop
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <ConfirmationDialog
        open={Boolean(stopping)}
        title={`Stop “${stopping?.title}”?`}
        price={0}
        balance={0}
        confirmLabel="Stop stream"
        loading={busy}
        onConfirm={() => void stop()}
        onCancel={() => setStopping(null)}
      >
        <div style={{ textAlign: 'left', marginTop: 'var(--fl-space-3)' }}>
          <Input
            label="Reason shown to the creator (optional)"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Violation of community guidelines"
          />
        </div>
      </ConfirmationDialog>
    </div>
  );
}
