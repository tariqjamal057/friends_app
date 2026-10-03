import type { Tipper } from '../../pages/BroadcasterRoomPage';

export interface CreatorViewProps {
  viewerCount: number;
  tokensToday: number;
  newFollowersToday: number;
  pendingRequests: number;
  /** Session tip totals, top viewer first. */
  tippers: Tipper[];
  /**
   * The running goal and its lifetime progress. `raised` arrives from the
   * earnings rollups rather than this session's tips, so the host reads the
   * same number their viewers do.
   */
  goal: { label: string; target: number; raised: number } | null;
  followersTotal: number;
}

/**
 * The numbers a host actually steers by, on a tab instead of a separate
 * screen: how many are watching, what today has made, who just arrived, and
 * how the goal bar is tracking. Read-only on purpose — the controls that
 * change these live on their own tabs.
 */
export function CreatorViewPanel({
  viewerCount,
  tokensToday,
  newFollowersToday,
  pendingRequests,
  tippers,
  goal,
  followersTotal,
}: CreatorViewProps) {
  const pct = goal && goal.target > 0 ? Math.min(100, Math.round((goal.raised / goal.target) * 100)) : 0;

  return (
    <>
      <dl className="studio-deck__stats">
        <div className="studio-deck__stat">
          <dt>Viewers</dt>
          <dd>{viewerCount.toLocaleString()}</dd>
        </div>
        <div className="studio-deck__stat studio-deck__stat--brand">
          <dt>Tokens today</dt>
          <dd>{tokensToday.toLocaleString()}</dd>
        </div>
        <div className="studio-deck__stat">
          <dt>New followers</dt>
          <dd>+{newFollowersToday}</dd>
        </div>
        <div className="studio-deck__stat">
          <dt>Private requests</dt>
          <dd>{pendingRequests}</dd>
        </div>
      </dl>

      {goal && goal.target > 0 ? (
        <div className="studio-deck__card">
          <p>
            <b>Live goal</b> — {goal.label}
          </p>
          <div
            className="studio-deck__card-bar"
            role="progressbar"
            aria-valuenow={pct}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label={`${goal.label} progress`}
          >
            <span style={{ width: `${pct}%` }} />
          </div>
          <p>
            {goal.raised.toLocaleString()} / {goal.target.toLocaleString()} tokens
          </p>
        </div>
      ) : null}

      <div className="studio-deck__card">
        <p>
          <b>Top tippers this session</b>
        </p>
        <p>
          {tippers.length === 0
            ? 'No tips yet this session.'
            : tippers
                .slice(0, 5)
                .map((t, i) => `${['🥇', '🥈', '🥉'][i] ?? '💠'} ${t.senderName} · ${t.totalTokens.toLocaleString()}`)
                .join('   ')}
        </p>
      </div>

      <div className="studio-deck__card">
        <p>
          <b>{followersTotal.toLocaleString()}</b>{' '}
          {followersTotal === 1 ? 'person follows' : 'people follow'} your show
        </p>
      </div>
    </>
  );
}
