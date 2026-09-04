import { ErrorState, PageHeader, Skeleton, StatCard } from '@friend-live/ui';
import { adminApi } from '../api/resources';
import { useApi } from '../lib/useApi';

export function DashboardPage() {
  const { data, loading, error, refetch } = useApi(() => adminApi.analytics());

  if (loading) {
    return (
      <div className="fl-page fl-page--lg">
        <PageHeader title="Dashboard" />
        <div className="fl-stat-grid">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} height={96} />
          ))}
        </div>
      </div>
    );
  }
  if (error) return <ErrorState message={error} retryLabel="Retry" onRetry={refetch} />;
  if (!data) return null;

  return (
    <div className="fl-page fl-page--lg">
      <PageHeader title="Dashboard" subtitle="Platform health at a glance (7-day windows)." />
      <div className="fl-stat-grid">
        <StatCard label="Users" value={data.totals.users.toLocaleString()} hint={`${data.activity.signups7d} new in 7d`} />
        <StatCard label="Creators" value={data.totals.creators.toLocaleString()} hint={`${data.activity.dau} active today`} />
        <StatCard label="Live now" value={String(data.totals.liveNow)} hint={`${data.totals.streamsToday} streams in 24h`} tone="brand" />
        <StatCard label="Revenue (7d)" value={`₹${data.tokens.revenueInr7d.toLocaleString()}`} hint={`${data.tokens.purchased7d.toLocaleString()} tokens sold`} tone="token" />
        <StatCard label="Open reports" value={String(data.totals.openReports)} hint="Awaiting moderation" tone={data.totals.openReports > 0 ? 'warning' : 'default'} />
        <StatCard label="Open tickets" value={String(data.totals.openTickets)} hint="Support queue" tone={data.totals.openTickets > 0 ? 'warning' : 'default'} />
        <StatCard label="Pending verification" value={String(data.totals.pendingVerifications)} hint="Creator applications" />
        <StatCard label="Gifts sent (7d)" value={data.activity.gifts7d.toLocaleString()} hint={`${data.tokens.spent7d.toLocaleString()} tokens spent`} />
      </div>

      <div className="fl-rail__head" style={{ marginTop: 'var(--fl-space-6)', marginBottom: 'var(--fl-space-3)' }}>
        <h2 className="fl-eyebrow" style={{ margin: 0 }}>
          Top creators by gifts · 7d
        </h2>
      </div>
      {data.topCreators.length === 0 ? (
        <p className="fl-muted">No gift activity this week.</p>
      ) : (
        <div className="fl-table-wrap">
          <table className="fl-table">
            <thead>
              <tr>
                <th>Creator</th>
                <th>Handle</th>
                <th>Tokens received</th>
              </tr>
            </thead>
            <tbody>
              {data.topCreators.map((c) => (
                <tr key={c.creatorId}>
                  <td>{c.displayName}</td>
                  <td>@{c.handle}</td>
                  <td>{c.tokensReceived7d.toLocaleString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
