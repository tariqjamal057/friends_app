import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  Avatar,
  Badge,
  Button,
  CreatorStatusBadge,
  ErrorState,
  FollowButton,
  ReportDialog,
  Skeleton,
  useToast,
} from '@friend-live/ui';
import type { CreatorStatus } from '@friend-live/contracts';
import { conversationsApi, reportsApi, safetyApi, usersApi } from '../api/resources';
import { useApi } from '../lib/useApi';
import { usePresence } from '../lib/presence';
import { CreatorMemberships } from '../components/CreatorMemberships';
import { CreatorCalls } from '../components/CreatorCalls';

export function CreatorProfilePage() {
  const { handle } = useParams<{ handle: string }>();
  const navigate = useNavigate();
  const { toast } = useToast();
  const { data, loading, error, refetch } = useApi(() => usersApi.creatorByHandle(handle!), [handle]);
  const { subscribe, statusOf } = usePresence();
  const [reportOpen, setReportOpen] = useState(false);

  useEffect(() => {
    if (data) subscribe([data.userId]);
  }, [data, subscribe]);

  const status: CreatorStatus = data ? (statusOf(data.userId) !== 'offline' ? statusOf(data.userId) : data.presence) : 'offline';

  const blockCreator = async () => {
    if (!data) return;
    try {
      await safetyApi.block(data.userId);
      toast('User blocked.', 'success');
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Could not block user.', 'error');
    }
  };

  return (
    <div className="fl-page">
      {loading ? (
        <Skeleton height={200} />
      ) : error ? (
        <ErrorState message={error} retryLabel="Retry" onRetry={refetch} />
      ) : !data ? (
        <ErrorState message="Creator not found." />
      ) : (
        <div className="fl-stack">
          <div className="fl-card">
            <div className="fl-card__body fl-toolbar">
              <div className="fl-row">
                <Avatar src={data.avatarUrl} alt={data.displayName} size={72} status={data.verificationStatus === 'verified' ? 'verified' : 'none'} />
                <div className="fl-stack" style={{ gap: 2 }}>
                  <div className="fl-row" style={{ gap: 'var(--fl-space-2)' }}>
                    <h1 style={{ margin: 0, fontSize: 'var(--fl-font-lg)' }}>{data.displayName}</h1>
                    {data.verificationStatus === 'verified' ? <Badge variant="verified">Verified</Badge> : null}
                  </div>
                  <span className="fl-muted">@{data.handle}</span>
                  <div className="fl-row" style={{ gap: 'var(--fl-space-2)' }}>
                    <CreatorStatusBadge status={status} />
                    <span style={{ fontSize: 'var(--fl-font-sm)' }}>{data.followerCount} followers</span>
                  </div>
                </div>
              </div>
              <div className="fl-row" style={{ gap: 'var(--fl-space-2)' }}>
                {status === 'live' && (data.liveRoomId || true) ? (
                  <Button
                    size="sm"
                    onClick={() => {
                      const liveId = data.liveRoomId;
                      if (liveId) navigate(`/live/${liveId}`);
                    }}
                  >
                    Watch live
                  </Button>
                ) : null}
                <FollowButton following={data.isFollowing ?? false} onToggle={(next) => (next ? usersApi.follow(data.userId) : usersApi.unfollow(data.userId))} />
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={async () => {
                    const convo = await conversationsApi.open(data.userId);
                    navigate(`/messages/${convo.id}`);
                  }}
                >
                  Message
                </Button>
                <Button variant="ghost" size="sm" onClick={() => setReportOpen(true)}>
                  Report
                </Button>
                <Button variant="ghost" size="sm" onClick={() => void blockCreator()}>
                  Block
                </Button>
              </div>
            </div>
            {data.bio ? <p>{data.bio}</p> : null}
          </div>
          <CreatorCalls creatorId={data.userId} />
          <CreatorMemberships creatorId={data.userId} />
        </div>
      )}

      <ReportDialog
        open={reportOpen}
        onClose={() => setReportOpen(false)}
        targetType="user"
        targetLabel={data?.displayName ?? 'creator'}
        onSubmit={async (payload) => {
          if (!data) return;
          await reportsApi.create({ targetType: 'user', targetId: data.userId, ...payload });
        }}
      />
    </div>
  );
}
