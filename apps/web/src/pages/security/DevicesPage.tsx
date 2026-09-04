import { useState } from 'react';
import { Button, DeviceRow, EmptyState, ErrorState, PageHeader, Skeleton, useToast } from '@friend-live/ui';
import type { SessionInfo } from '@friend-live/contracts';
import { securityApi } from '../../api/resources';
import { useApi } from '../../lib/useApi';

export function DevicesPage() {
  const { toast } = useToast();
  const { data, loading, error, refetch } = useApi(() => securityApi.sessions());
  const [revokingId, setRevokingId] = useState('');

  const revoke = async (session: SessionInfo) => {
    setRevokingId(session.id);
    try {
      await securityApi.revokeSession(session.id);
      toast('Device logged out.', 'success');
      refetch();
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Could not log out device.', 'error');
    } finally {
      setRevokingId('');
    }
  };

  const revokeOthers = async () => {
    try {
      const res = await securityApi.revokeOthers();
      toast(`Logged out ${res.revoked} other device${res.revoked === 1 ? '' : 's'}.`, 'success');
      refetch();
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Could not log out devices.', 'error');
    }
  };

  return (
    <div className="fl-page fl-page--md">
      <div className="fl-toolbar">
        <PageHeader title="Devices & sessions" subtitle="Where you are signed in." />
        <Button variant="ghost" size="sm" onClick={() => void revokeOthers()}>
          Log out other devices
        </Button>
      </div>
      {loading ? (
        <div className="fl-stack">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} height={56} />
          ))}
        </div>
      ) : error ? (
        <ErrorState message={error} retryLabel="Retry" onRetry={refetch} />
      ) : !data || data.length === 0 ? (
        <EmptyState title="No active sessions" />
      ) : (
        <div className="fl-card">
          <div className="fl-card__body">
            {data.map((s) => (
              <DeviceRow key={s.id} session={s} onRevoke={(session) => void revoke(session)} revoking={revokingId === s.id} />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
