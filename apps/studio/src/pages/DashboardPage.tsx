import { Link } from 'react-router-dom';
import {
  Badge,
  Button,
  CreatorStatusBadge,
  EmptyState,
  ErrorState,
  PageHeader,
  Skeleton,
  StatCard,
  StatGrid,
} from '@friend-live/ui';
import type { CreatorStatus } from '@friend-live/contracts';
import { studioApi, type StudioOverview } from '../api/resources';
import { useApi } from '../lib/useApi';

export function DashboardPage() {
  const { data, loading, error, refetch } = useApi<StudioOverview>(() => studioApi.overview());

  return (
    <div className="fl-page">
      <PageHeader title="Dashboard" />
      {loading ? (
        <Skeleton height={160} />
      ) : error ? (
        <ErrorState message={error} retryLabel="Retry" onRetry={refetch} />
      ) : !data ? (
        <EmptyState title="No studio data" />
      ) : (
        <div className="fl-stack fl-stack--lg">
          <section className="fl-console" aria-label="Live status">
            {data.liveRoom ? (
              <>
                <div className="fl-console__copy">
                  <p className="fl-console__eyebrow">
                    <span className="fl-spotlight__dot fl-pulse" aria-hidden="true" />
                    On air
                  </p>
                  <h2 className="fl-console__title">{data.liveRoom.title}</h2>
                  <p className="fl-console__meta">
                    {data.liveRoom.status === 'paused' ? 'Paused' : 'Live'} &middot;{' '}
                    <span className="fl-num">{data.liveRoom.currentParticipants}</span> watching
                  </p>
                </div>
                <Link to={`/live/${data.liveRoom.id}`}>
                  <Button size="lg">Open live room</Button>
                </Link>
              </>
            ) : (
              <>
                <div className="fl-console__copy">
                  <p className="fl-console__eyebrow">Off air</p>
                  <h2 className="fl-console__title">The room is dark.</h2>
                  <p className="fl-console__meta">
                    Your followers get a notification the moment you go live.
                  </p>
                </div>
                <Link to="/go-live">
                  <Button size="lg">Go live</Button>
                </Link>
              </>
            )}
          </section>

          <StatGrid>
            <StatCard label="Followers" value={data.followerCount.toLocaleString()} />
            <StatCard
              label="Viewers now"
              value={(data.liveRoom?.currentParticipants ?? 0).toLocaleString()}
              tone={data.liveRoom ? 'brand' : 'default'}
              hint={data.liveRoom ? undefined : 'You are offline'}
            />
            <StatCard
              label="Verification"
              value={<span style={{ textTransform: 'capitalize' }}>{data.verificationStatus}</span>}
              hint={data.verificationStatus === 'verified' ? undefined : 'Apply in Onboarding'}
            />
          </StatGrid>

          <div className="fl-card">
            <div className="fl-card__body fl-row" style={{ justifyContent: 'space-between', flexWrap: 'wrap' }}>
              <div>
                <h2 className="fl-display" style={{ margin: 0, fontSize: 'var(--fl-font-lg)' }}>
                  {data.displayName}
                </h2>
                <span className="fl-muted">@{data.handle}</span>
              </div>
              <div className="fl-row" style={{ gap: 'var(--fl-space-2)' }}>
                <CreatorStatusBadge status={data.presence as CreatorStatus} />
                {data.verificationStatus === 'verified' ? <Badge variant="verified">Verified</Badge> : null}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
