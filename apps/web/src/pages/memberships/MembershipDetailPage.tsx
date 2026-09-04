import { useParams } from 'react-router-dom';
import { ErrorState, MembershipCard, PageHeader, Skeleton } from '@friend-live/ui';
import { membershipsApi } from '../../api/resources';
import { useApi } from '../../lib/useApi';

export function MembershipDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { data, loading, error, refetch } = useApi(() => membershipsApi.get(id!), [id]);

  if (loading) return <Skeleton height={200} />;
  if (error) return <ErrorState message={error} retryLabel="Retry" onRetry={refetch} />;
  if (!data) return <ErrorState message="Membership not found." />;

  const plan = data.plan ?? { id: data.planId, creatorId: '', name: 'Plan', priceTokens: 0, period: 'monthly' as const, benefits: [], active: true };

  return (
    <div className="fl-page fl-page--xs">
      <PageHeader title="Membership" />
      <MembershipCard
        plan={plan}
        status={data.status}
        onCancel={data.status === 'active' ? () => membershipsApi.cancel(data.id).then(() => refetch()) : undefined}
      />
      <div style={{ fontSize: 'var(--fl-font-sm)', color: 'var(--fl-neutral-500)', marginTop: 'var(--fl-space-3)' }}>
        Started {new Date(data.startedAt).toLocaleDateString()}
        {data.renewsAt ? ` · Renews ${new Date(data.renewsAt).toLocaleDateString()}` : ''}
      </div>
    </div>
  );
}
