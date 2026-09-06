import { Link } from 'react-router-dom';
import { Button, EmptyState, ErrorState, Skeleton } from '@friend-live/ui';
import { studioApi, type StudioOverview } from '../api/resources';
import { useApi } from '../lib/useApi';

export function DashboardPage() {
  const { data, loading, error, refetch } = useApi<StudioOverview>(() => studioApi.overview());

  return (
    <div className="studio-page">
      <div className="studio-page-heading">
        <div>
          <p className="studio-kicker">Sunday, September 6, 2026</p>
          <h1>Good evening, {data?.displayName?.split(' ')[0] ?? 'creator'}.</h1>
          <p className="studio-page-heading__sub">Your room is ready when you are.</p>
        </div>
        <Link to="/go-live"><Button className="studio-live-button">Start a broadcast <span aria-hidden="true">↗</span></Button></Link>
      </div>
      {loading ? (
        <div className="studio-dashboard-grid"><Skeleton height={360} /><Skeleton height={360} /></div>
      ) : error ? (
        <ErrorState message={error} retryLabel="Retry" onRetry={refetch} />
      ) : !data ? (
        <EmptyState title="No studio data" />
      ) : (
        <div className="studio-dashboard">
          <section className="studio-preview-panel" aria-label="Live status">
            <div className="studio-panel-heading">
              <div><span className="studio-live-dot" /> <span>Broadcast preview</span></div>
              <span className="studio-panel-heading__meta">{data.liveRoom ? 'LIVE' : 'OFFLINE'}</span>
            </div>
            <div className="studio-preview-stage">
              <div className="studio-preview-placeholder">
                <span className="studio-preview-placeholder__orb">f</span>
                <strong>{data.liveRoom ? data.liveRoom.title : 'Your stage is waiting'}</strong>
                <span>{data.liveRoom ? 'Broadcast is active' : 'Start a broadcast to welcome your audience'}</span>
              </div>
              <div className="studio-preview-stage__corner">16:9</div>
            </div>
            <div className="studio-preview-footer">
              <div className="studio-preview-footer__stats"><span><i className="studio-stat-dot studio-stat-dot--green" /> Camera ready</span><span><i className="studio-stat-dot studio-stat-dot--amber" /> Mic ready</span></div>
              {data.liveRoom ? <Link to={`/live/${data.liveRoom.id}`}><Button size="sm">Open live room</Button></Link> : <Link to="/go-live"><Button size="sm">Set up broadcast</Button></Link>}
            </div>
          </section>

          <section className="studio-audience-panel">
            <div className="studio-panel-heading">
              <div><span className="studio-panel-icon">◉</span> Public room</div>
              <button className="studio-more" aria-label="More room options" type="button">•••</button>
            </div>
            <div className="studio-chat-empty">
              <span className="studio-chat-empty__icon">✦</span>
              <strong>Your audience will appear here</strong>
              <span>Chat, tips, and requests stay close while you broadcast.</span>
            </div>
            <div className="studio-chat-composer"><span>Public message...</span><button type="button" aria-label="Send message">↗</button></div>
          </section>

          <aside className="studio-users-panel">
            <div className="studio-panel-heading"><div><span className="studio-panel-icon">♟</span> Users <strong>{data.liveRoom?.currentParticipants ?? 0}</strong></div><button className="studio-more" aria-label="More users options" type="button">•••</button></div>
            <div className="studio-users-empty"><span className="studio-users-empty__number">{data.liveRoom?.currentParticipants ?? 0}</span><span>viewers in your room</span></div>
            <div className="studio-users-footer"><span>Top tippers</span><span aria-hidden="true">⌄</span></div>
          </aside>

          <section className="studio-insight-strip">
            <div className="studio-insight"><span className="studio-insight__icon studio-insight__icon--pink">↗</span><div><span>Followers</span><strong>{data.followerCount.toLocaleString()}</strong></div><small>+12% this week</small></div>
            <div className="studio-insight"><span className="studio-insight__icon studio-insight__icon--amber">¢</span><div><span>Earned this month</span><strong>0 <small>tokens</small></strong></div><small>Start earning today</small></div>
            <div className="studio-insight"><span className="studio-insight__icon studio-insight__icon--blue">◇</span><div><span>Verification</span><strong style={{ textTransform: 'capitalize' }}>{data.verificationStatus}</strong></div><small>{data.verificationStatus === 'verified' ? 'Profile is trusted' : 'Complete onboarding'}</small></div>
          </section>

          <section className="studio-activity-panel">
            <div className="studio-section-heading"><div><p className="studio-kicker">Keep momentum</p><h2>Next on your studio</h2></div><Link to="/schedule">View schedule →</Link></div>
            <div className="studio-activity-list">
              <div className="studio-activity-item"><span className="studio-activity-item__time">NOW</span><div><strong>Make your first broadcast</strong><span>Invite your audience into the room and start building your streak.</span></div><Link to="/go-live">Set up →</Link></div>
              <div className="studio-activity-item"><span className="studio-activity-item__time">TIP</span><div><strong>Complete your profile</strong><span>Add details and preview media so new viewers know what to expect.</span></div><Link to="/settings/profile">Edit →</Link></div>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
