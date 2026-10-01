import { useState } from 'react';
import {
  Button,
  EmptyState,
  ErrorState,
  Input,
  PageHeader,
  Skeleton,
  useToast,
} from '@friend-live/ui';
import { authApi } from '../api/resources';
import { mediaUrl } from '../api/client';
import { useApi } from '../lib/useApi';
import { useProfileMedia } from '../lib/useProfileMedia';

/**
 * Studio "My content" tab (the CRE-02 reverse side): upload VOD videos and
 * photos to the creator gallery, mirroring the reference "Upload Video /
 * Upload Photo" cards. The media calls live in `useProfileMedia`, shared with
 * the profile page, so publishing here is visible there without a refetch.
 */
export function MediaPage() {
  const { data: me, loading: profileLoading } = useApi(() => authApi.me());
  const creatorId = me?.id ?? null;
  const { toast } = useToast();
  const media = useProfileMedia(creatorId);
  const [videoTitle, setVideoTitle] = useState('');
  const [videoFile, setVideoFile] = useState<File | null>(null);

  async function addVideo() {
    if (!videoFile) return;
    if (!videoTitle.trim()) {
      toast('Give the video a title first.', 'error');
      return;
    }
    if (await media.addVideo(videoTitle, videoFile)) {
      setVideoTitle('');
      setVideoFile(null);
    }
  }

  if (!creatorId) {
    return (
      <div className="fl-page fl-page--md">
        <Skeleton height={200} />
      </div>
    );
  }

  return (
    <div className="fl-page fl-page--md">
      <PageHeader title="My content" subtitle="Videos and photos shown on your public profile." />

      {media.error ? (
        <ErrorState message={media.error} retryLabel="Reload" onRetry={() => void media.reload()} />
      ) : null}

      <article className="fl-card">
        <div className="fl-card__body fl-stack">
          <h2 className="fl-card__title">Upload video</h2>
          <div className="fl-form-grid">
            <Input
              value={videoTitle}
              onChange={(e) => setVideoTitle(e.target.value)}
              placeholder="Video title"
              aria-label="Video title"
            />
            <input
              type="file"
              accept="video/mp4,video/webm,video/quicktime"
              onChange={(e) => setVideoFile(e.target.files?.[0] ?? null)}
              aria-label="Video file"
            />
          </div>
          <div className="fl-row">
            <Button
              loading={media.busy === 'video'}
              disabled={!videoFile || media.busy !== null}
              onClick={() => void addVideo()}
            >
              Publish video
            </Button>
          </div>
        </div>
      </article>

      <article className="fl-card">
        <div className="fl-card__body fl-stack">
          <h2 className="fl-card__title">Upload photos</h2>
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp,image/heic"
            multiple
            disabled={media.busy !== null}
            onChange={(e) => void media.addPhotos(e.target.files)}
            aria-label="Photo files"
          />
          {media.loading ? (
            <Skeleton height={120} />
          ) : media.photos.length > 0 ? (
            <div className="fl-creator-media fl-creator-media--photos">
              {media.photos.map((photo) => (
                <div key={photo.id} className="fl-creator-media__item">
                  <img
                    className="fl-creator-media__photo"
                    src={mediaUrl(photo.url)}
                    alt="Profile photo"
                  />
                  <Button
                    variant="ghost"
                    size="sm"
                    loading={media.busy === 'photo'}
                    onClick={() => void media.removePhoto(photo.id)}
                  >
                    Remove
                  </Button>
                </div>
              ))}
            </div>
          ) : (
            <EmptyState
              title="No photos yet"
              description="Upload your first photos to appear on your profile."
            />
          )}
        </div>
      </article>

      <article className="fl-card">
        <div className="fl-card__body fl-stack">
          <h2 className="fl-card__title">Published videos</h2>
          {profileLoading || media.loading ? (
            <Skeleton height={120} />
          ) : media.videos.length > 0 ? (
            <div className="fl-stack">
              {media.videos.map((video) => (
                <div
                  key={video.id}
                  className="fl-toolbar"
                  style={{ padding: 'var(--fl-space-2) 0' }}
                >
                  <div>
                    <strong>{video.title}</strong>
                    <div className="fl-muted" style={{ fontSize: 'var(--fl-font-sm)' }}>
                      {video.views} views
                    </div>
                  </div>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => void media.removeVideo(video.id)}
                  >
                    Remove
                  </Button>
                </div>
              ))}
            </div>
          ) : (
            <EmptyState
              title="No videos yet"
              description="Publish a video and it appears on your profile Videos tab."
            />
          )}
        </div>
      </article>
    </div>
  );
}
