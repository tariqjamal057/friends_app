import { ErrorState, PageHeader, Skeleton } from '@friend-live/ui';
import { studioApi } from '../api/resources';
import type { CreatorEarnings } from '@friend-live/contracts';
import { useApi } from '../lib/useApi';

const ROWS: { key: keyof Omit<CreatorEarnings, 'total' | 'monthTotal'>; label: string }[] = [
  { key: 'gifts', label: 'Gifts' },
  { key: 'sessions', label: 'Private sessions' },
  { key: 'memberships', label: 'Memberships' },
  { key: 'groupRooms', label: 'Paid group rooms' },
];

export function EarningsPage() {
  const { data, loading, error, refetch } = useApi(() => studioApi.earnings());

  if (loading) return <Skeleton height={200} />;
  if (error) return <ErrorState message={error} retryLabel="Retry" onRetry={refetch} />;
  if (!data) return <ErrorState message="No earnings data." />;

  return (
    <div className="fl-page fl-page--sm">
      <PageHeader title="Earnings" />
      <div
        className="fl-card"
        style={{
          padding: 'var(--fl-space-6) var(--fl-space-5)',
          textAlign: 'center',
          marginBottom: 'var(--fl-space-4)',
        }}
      >
        <p className="fl-eyebrow" style={{ margin: '0 0 var(--fl-space-2)' }}>
          Total earned
        </p>
        <div
          className="fl-num"
          style={{
            fontSize: 'var(--fl-font-d2)',
            fontWeight: 600,
            letterSpacing: '-0.02em',
            color: 'var(--fl-accent-text)',
          }}
        >
          {data.total.toLocaleString()}
          <span
            style={{
              fontSize: 'var(--fl-font-sm)',
              fontWeight: 500,
              fontFamily: 'var(--fl-font-family)',
              letterSpacing: 0,
              color: 'var(--fl-neutral-500)',
            }}
          >
            {' '}
            tokens
          </span>
        </div>
      </div>
      <div className="fl-card" style={{ padding: 'var(--fl-space-4)' }}>
        {ROWS.map((row, i) => (
          <div
            key={row.key}
            className="fl-toolbar"
            style={{
              padding: 'var(--fl-space-3) 0',
              borderBottom:
                i < ROWS.length - 1 ? '1px solid var(--fl-border)' : undefined,
            }}
          >
            <span style={{ color: 'var(--fl-neutral-600)' }}>{row.label}</span>
            <span className="fl-num" style={{ fontWeight: 600 }}>
              {data[row.key].toLocaleString()} tokens
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
