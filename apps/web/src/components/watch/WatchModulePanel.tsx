import { useState } from 'react';
import { BadgeCheck, Clapperboard, Image as ImageIcon, UserRound, X } from 'lucide-react';
import { clockLabel, CreatorGoalPill } from '@friend-live/ui';
import type { CreatorProfile, CreatorVideo } from '@friend-live/contracts';
import { contentApi, resolveMediaUrl } from '../../api/resources';
import { useApi } from '../../lib/useApi';

type WatchModule = 'profile' | 'videos' | 'photos';

const MODULES: { id: WatchModule; label: string; Icon: typeof UserRound }[] = [
  { id: 'profile', label: 'Profile', Icon: UserRound },
  { id: 'videos', label: 'Videos', Icon: Clapperboard },
  { id: 'photos', label: 'Photos', Icon: ImageIcon },
];

/** "18.2K" / "412" — compact counts for the in-frame profile panel. */
function compact(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return String(n);
}

export interface WatchModulePanelProps {
  creator: CreatorProfile;
  /** Live room title, shown as the panel's subtitle on the profile tab. */
  title: string;
  onViewProfile: () => void;
  onPlayVideo: (video: CreatorVideo) => void;
}

/**
 * In-frame creator panel on the stage: a module strip (Profile / Videos /
 * Photos) that opens a glass panel over the video. Media is fetched the
 * first time its tab is opened rather than on mount, so entering a room
 * costs one request, not three.
 */
export function WatchModulePanel({ creator, title, onViewProfile, onPlayVideo }: WatchModulePanelProps) {
  const [active, setActive] = useState<WatchModule>('profile');
  // A 16:9 phone stage is ~220px tall; opening the panel there would bury the
  // video under chrome, so it starts closed below the desktop breakpoint.
  const [open, setOpen] = useState(
    () => typeof window === 'undefined' || window.matchMedia('(min-width: 1081px)').matches,
  );
  const creatorId = creator.userId;

  const { data: videos, loading: videosLoading } = useApi(
    () => (active === 'videos' ? contentApi.videos(creatorId) : Promise.resolve(null)),
    [active, creatorId],
  );
  const { data: photos, loading: photosLoading } = useApi(
    () => (active === 'photos' ? contentApi.photos(creatorId) : Promise.resolve(null)),
    [active, creatorId],
  );

  const videoList = videos ?? [];
  const photoList = photos ?? [];
  // Already on the CreatorProfile the panel was handed, so surfacing the goal
  // here costs no extra request.
  const goal = creator.goal;

  return (
    <>
      <div className="fl-watch__module-strip" role="tablist" aria-label="Creator modules">
        {MODULES.map(({ id, label, Icon }) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={open && active === id}
            className={`fl-watch__module-tab${open && active === id ? ' fl-watch__module-tab--active' : ''}`}
            onClick={() => {
              if (open && active === id) {
                setOpen(false);
                return;
              }
              setActive(id);
              setOpen(true);
            }}
          >
            <Icon size={14} strokeWidth={2} aria-hidden="true" />
            {label}
          </button>
        ))}
        {open ? (
          <button
            type="button"
            className="fl-watch__module-tab fl-watch__module-close"
            aria-label="Close panel"
            title="Close panel"
            onClick={() => setOpen(false)}
          >
            <X size={14} strokeWidth={2} aria-hidden="true" />
          </button>
        ) : null}
      </div>

      {open ? (
        <div className="fl-watch__panel" role="tabpanel" aria-label={MODULES.find((m) => m.id === active)?.label}>
          {active === 'profile' ? (
            <div className="fl-watch__panel-profile">
              <img
                src={creator.avatarUrl ?? ''}
                alt={`${creator.displayName} profile`}
                width={64}
                height={64}
                style={{ width: 64, height: 64, borderRadius: 'var(--fl-radius-lg)', objectFit: 'cover', border: '2px solid rgba(255,255,255,.3)' }}
              />
              <div className="fl-watch__panel-profile-copy">
                <p className="fl-watch__panel-name">
                  {creator.displayName}
                  {creator.verificationStatus === 'verified' ? (
                    <BadgeCheck
                      size={16}
                      strokeWidth={2.5}
                      className="fl-watch__verified"
                      aria-label="Verified creator"
                    />
                  ) : null}
                </p>
                <p className="fl-watch__panel-bio">{creator.bio?.trim() || title}</p>
                <div className="fl-watch__panel-stats">
                  <span>
                    <b className="fl-watch__num">{compact(creator.followerCount)}</b> followers
                  </span>
                  {creator.categories.length > 0 ? <span>{creator.categories.join(' · ')}</span> : null}
                  {creator.country ? <span>{creator.country}</span> : null}
                </div>
              </div>
              <button type="button" className="fl-watch__panel-cta" onClick={onViewProfile}>
                View profile
              </button>
            </div>
          ) : null}

          {active === 'videos' ? (
            videosLoading ? (
              <p className="fl-watch__panel-loading">Loading videos…</p>
            ) : videoList.length === 0 ? (
              <p className="fl-watch__panel-empty">No videos yet.</p>
            ) : (
              <div className="fl-watch__panel-grid fl-watch__panel-grid--videos">
                {videoList.map((video) => (
                  <button
                    key={video.id}
                    type="button"
                    className="fl-watch__panel-tile"
                    title={video.title}
                    onClick={() => onPlayVideo(video)}
                  >
                    {video.thumbnailUrl ? (
                      <img src={resolveMediaUrl(video.thumbnailUrl)} alt={video.title} loading="lazy" />
                    ) : (
                      <span className="fl-watch__panel-empty" style={{ display: 'grid', placeItems: 'center', height: '100%' }}>
                        {video.title}
                      </span>
                    )}
                    {typeof video.durationSec === 'number' ? (
                      <span className="fl-watch__panel-duration">{clockLabel(video.durationSec)}</span>
                    ) : null}
                    {goal ? (
                      <span className="fl-watch__panel-tile-goal">
                        <CreatorGoalPill label={goal.label} target={goal.target} raised={goal.raised} />
                      </span>
                    ) : null}
                  </button>
                ))}
              </div>
            )
          ) : null}

          {active === 'photos' ? (
            photosLoading ? (
              <p className="fl-watch__panel-loading">Loading photos…</p>
            ) : photoList.length === 0 ? (
              <p className="fl-watch__panel-empty">No photos yet.</p>
            ) : (
              <div className="fl-watch__panel-grid fl-watch__panel-grid--photos">
                {photoList.map((photo) => (
                  <span key={photo.id} className="fl-watch__panel-tile">
                    <img src={resolveMediaUrl(photo.url)} alt={`${creator.displayName} photo`} loading="lazy" />
                  </span>
                ))}
              </div>
            )
          ) : null}
        </div>
      ) : null}
    </>
  );
}
