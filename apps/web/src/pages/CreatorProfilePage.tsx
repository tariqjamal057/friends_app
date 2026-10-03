import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  Button,
  CreatorGoalBar,
  ErrorState,
  ReportDialog,
  Skeleton,
  Tabs,
  useToast,
} from '@friend-live/ui';
import type { CreatorGoal, CreatorPhoto, CreatorStatus, CreatorVideo } from '@friend-live/contracts';
import { conversationsApi, contentApi, reportsApi, safetyApi, usersApi } from '../api/resources';
import { useApi } from '../lib/useApi';
import { usePresence } from '../lib/presence';
import { CreatorMemberships } from '../components/CreatorMemberships';
import { CreatorCalls } from '../components/CreatorCalls';
import { CreatorAboutPanel } from '../components/creator/CreatorAboutPanel';
import { CreatorTipsPanel } from '../components/creator/CreatorTipsPanel';
import { CreatorVideosTab, CreatorPhotosTab } from '../components/creator/CreatorMediaGrid';
import { CreatorProfileHeader } from '../components/creator/CreatorProfileHeader';
import { GoalSupportDialog } from '../components/creator/GoalSupportDialog';

type ProfileTab = 'profile' | 'videos' | 'photos';

const MEDIA_TABS = [
  { id: 'profile', label: 'Profile' },
  { id: 'videos', label: 'Videos' },
  { id: 'photos', label: 'Photos' },
];

export function CreatorProfilePage() {
  const { handle } = useParams<{ handle: string }>();
  const navigate = useNavigate();
  const { toast } = useToast();
  const { data, loading, error, refetch } = useApi(() => usersApi.creatorByHandle(handle!), [handle]);
  const { data: videos, loading: videosLoading, error: videosError, refetch: refetchVideos } =
    useApi<CreatorVideo[]>(
      () => (data ? contentApi.videos(data.userId) : Promise.resolve([])),
      [data?.userId],
    );
  const { data: photos, loading: photosLoading, error: photosError, refetch: refetchPhotos } =
    useApi<CreatorPhoto[]>(
      () => (data ? contentApi.photos(data.userId) : Promise.resolve([])),
      [data?.userId],
    );
  const { subscribe, statusOf } = usePresence();
  const [reportOpen, setReportOpen] = useState(false);
  const [tab, setTab] = useState<ProfileTab>('profile');
  // The goal arrives on the profile, but a contribution changes it — hold a
  // local override so the bar moves the instant a viewer supports it rather
  // than waiting on a refetch.
  const [goalOverride, setGoalOverride] = useState<CreatorGoal | null>(null);
  const [supportOpen, setSupportOpen] = useState(false);
  const goal = goalOverride ?? data?.goal ?? null;

  useEffect(() => {
    if (data) subscribe([data.userId]);
  }, [data, subscribe]);

  const status: CreatorStatus = data
    ? statusOf(data.userId) !== 'offline'
      ? statusOf(data.userId)
      : data.presence
    : 'offline';

  const shareUrl = useMemo(
    () => (data ? `${window.location.origin}/creator/${data.handle}` : ''),
    [data],
  );

  const share = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      toast('Profile link copied.', 'success');
    } catch {
      toast('Could not copy the profile link.', 'error');
    }
  };

  const blockCreator = async () => {
    if (!data) return;
    try {
      await safetyApi.block(data.userId);
      toast('User blocked.', 'success');
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Could not block user.', 'error');
    }
  };

  if (loading) {
    return (
      <div className="fl-page">
        <Skeleton height={280} />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="fl-page">
        <ErrorState
          message={error ?? 'Creator not found.'}
          retryLabel={error ? 'Retry' : undefined}
          onRetry={error ? refetch : undefined}
        />
      </div>
    );
  }

  const metaText = data.categories.length > 0 ? data.categories.join(' · ') : undefined;
  const mediaReady = data.userId ? videos !== null && photos !== null : false;
  void mediaReady;

  return (
    <div className="fl-page">
      <div className="fl-stack">
        <CreatorProfileHeader
          displayName={data.displayName}
          handle={data.handle}
          avatarUrl={data.avatarUrl}
          bannerUrl={data.bannerUrl}
          verified={data.verificationStatus === 'verified'}
          status={status}
          followerCount={data.followerCount}
          metaText={metaText}
          isFollowing={Boolean(data.isFollowing)}
          isLive={status === 'live'}
          onWatchLive={() => {
            if (data.liveRoomId) navigate(`/live/${data.liveRoomId}`);
          }}
          onShare={() => void share()}
          onMessage={async () => {
            const convo = await conversationsApi.open(data.userId);
            navigate(`/messages/${convo.id}`);
          }}
          onFollowToggle={(next) => (next ? usersApi.follow(data.userId) : usersApi.unfollow(data.userId))}
        />

        <Tabs tabs={MEDIA_TABS} activeId={tab} onChange={(id) => setTab(id as ProfileTab)} />

        {tab === 'profile' ? (
          <div className="fl-creator-columns">
            <div className="fl-stack">
              <CreatorAboutPanel profile={data} />
              {data.bio ? (
                <article className="fl-card">
                  <div className="fl-card__body">
                    <h2 className="fl-card__title">About</h2>
                    <p style={{ margin: 0 }}>{data.bio}</p>
                  </div>
                </article>
              ) : null}
              <CreatorCalls creatorId={data.userId} />
            </div>
            <aside className="fl-stack">
              <article className="fl-card">
                <div className="fl-card__body">
                  <h2 className="fl-card__title">Private Shows</h2>
                  <p style={{ margin: 0 }} className="fl-muted">
                    {data.privateShows
                      ? 'Accepts private shows — request one from Messages.'
                      : 'Private shows are currently unavailable.'}
                  </p>
                </div>
              </article>
              {goal ? (
                <article className="fl-card">
                  <div className="fl-card__body">
                    <CreatorGoalBar
                      heading="Current goal"
                      label={goal.label}
                      target={goal.target}
                      raised={goal.raised}
                      action={
                        <Button size="sm" onClick={() => setSupportOpen(true)}>
                          Support this goal
                        </Button>
                      }
                    />
                  </div>
                </article>
              ) : null}
              <CreatorMemberships creatorId={data.userId} />
              <CreatorTipsPanel creatorId={data.userId} />
            </aside>
          </div>
        ) : null}

        {tab === 'videos' ? (
          <CreatorVideosTab
            videos={videos ?? []}
            loading={videosLoading && !videos}
            error={videosError ?? undefined}
            resolveUrl={(path) => path}
            onRetry={refetchVideos}
            goal={goal}
            onSupportGoal={() => setSupportOpen(true)}
          />
        ) : null}

        {tab === 'photos' ? (
          <CreatorPhotosTab
            photos={photos ?? []}
            loading={photosLoading && !photos}
            error={photosError ?? undefined}
            resolveUrl={(path) => path}
            onRetry={refetchPhotos}
          />
        ) : null}

        <article className="fl-card">
          <div className="fl-card__body fl-toolbar">
            <Button variant="ghost" size="sm" onClick={() => setReportOpen(true)}>
              Report
            </Button>
            <Button variant="ghost" size="sm" onClick={() => void blockCreator()}>
              Block
            </Button>
          </div>
        </article>
      </div>

      <ReportDialog
        open={reportOpen}
        onClose={() => setReportOpen(false)}
        targetType="user"
        targetLabel={data.displayName ?? 'creator'}
        onSubmit={async (payload) => {
          if (!data) return;
          await reportsApi.create({ targetType: 'user', targetId: data.userId, ...payload });
        }}
      />

      {goal ? (
        <GoalSupportDialog
          open={supportOpen}
          onClose={() => setSupportOpen(false)}
          creatorId={data.userId}
          creatorName={data.displayName}
          goal={goal}
          onSupported={setGoalOverride}
        />
      ) : null}
    </div>
  );
}
