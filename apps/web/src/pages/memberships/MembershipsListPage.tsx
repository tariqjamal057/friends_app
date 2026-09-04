import { useNavigate } from 'react-router-dom';
import { EmptyState, ErrorState, MembershipCard, PageHeader, Skeleton } from '@friend-live/ui';
import { membershipsApi } from '../../api/resources';
import { useApi } from '../../lib/useApi';

export function MembershipsListPage() {
  const navigate = useNavigate();
  const { data, loading, error, refetch } = useApi(() => membershipsApi.list());

  return (
    <div className="fl-page fl-page--lg">
      <PageHeader title="Memberships" />
      {loading ? (
        <Skeleton height={200} />
      ) : error ? (
        <ErrorState message={error} retryLabel="Retry" onRetry={refetch} />
      ) : !data || data.length === 0 ? (
        <EmptyState title="No memberships" description="Join a creator's membership plan to see it here." />
      ) : (
        <div className="fl-grid">
          {data.map((m) => (
            <MembershipCard
              key={m.id}
              plan={m.plan ?? { id: m.planId, creatorId: '', name: 'Plan', priceTokens: 0, period: 'monthly', benefits: [], active: true }}
              status={m.status}
              onCancel={() => membershipsApi.cancel(m.id).then(() => refetch())}
            />
          ))}
        </div>
      )}
      <button
        type="button"
        className="fl-button fl-button--ghost"
        style={{ marginTop: 'var(--fl-space-4)' }}
        onClick={() => navigate('/')}
      >
        Discover creators
      </button>
    </div>
  );
}
