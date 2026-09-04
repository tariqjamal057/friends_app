import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Avatar, Button, EmptyState, ErrorState, PageHeader, Skeleton, useToast } from '@friend-live/ui';
import type { BlockedUserRow } from '@friend-live/contracts';
import { safetyApi } from '../../api/resources';
import { useApi } from '../../lib/useApi';

export function BlockedUsersPage() {
  const { toast } = useToast();
  const navigate = useNavigate();
  const { data, loading, error, refetch } = useApi(() => safetyApi.blocked());
  const [busyId, setBusyId] = useState('');

  const unblock = async (row: BlockedUserRow) => {
    setBusyId(row.id);
    try {
      await safetyApi.unblock(row.id);
      toast('User unblocked.', 'success');
      refetch();
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Could not unblock user.', 'error');
    } finally {
      setBusyId('');
    }
  };

  return (
    <div className="fl-page fl-page--md">
      <PageHeader
        title="Blocked users"
        subtitle="Blocked people can't message you or interact with you."
        actions={
          <Button variant="ghost" size="sm" onClick={() => navigate('/profile/privacy')}>
            Privacy settings
          </Button>
        }
      />
      {loading ? (
        <div className="fl-stack">
          {[0, 1].map((i) => (
            <Skeleton key={i} height={56} />
          ))}
        </div>
      ) : error ? (
        <ErrorState message={error} retryLabel="Retry" onRetry={refetch} />
      ) : !data || data.items.length === 0 ? (
        <EmptyState title="No blocked users" description="You haven't blocked anyone." />
      ) : (
        <div className="fl-card">
          <div className="fl-card__body">
            {data.items.map((row) => (
              <div key={row.id} className="fl-device-row">
                <Avatar src={row.avatarUrl} alt={row.displayName ?? 'user'} size={40} />
                <div className="fl-device-row__meta">
                  <span className="fl-device-row__name">{row.displayName ?? row.handle ?? row.id.slice(0, 8)}</span>
                  <span className="fl-device-row__sub">Blocked {new Date(row.blockedAt).toLocaleDateString()}</span>
                </div>
                <Button variant="ghost" size="sm" loading={busyId === row.id} onClick={() => void unblock(row)}>
                  Unblock
                </Button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
