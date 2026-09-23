import { useState } from 'react';
import type { CreatorPhoto, CreatorVideo } from '@friend-live/contracts';
import { Button, EmptyState, ErrorState, Skeleton } from '@friend-live/ui';

function formatViews(views: number): string {
  return views >= 1000 ? `${(views / 1000).toFixed(1)}K` : String(views);
}

/** CRE-02 video card: 16:9 frame, view count, click-to-play in an overlay. */
export function CreatorVideosTab({
  videos,
  loading,
  error,
  resolveUrl,
  onRetry,
}: {
  videos?: CreatorVideo[];
  loading: boolean;
  error?: string;
  resolveUrl: (path: string) => string;
  onRetry: () => void;
}) {
  const [playing, setPlaying] = useState<CreatorVideo | null>(null);

  if (loading && !videos) return <Skeleton height={420} />;
  if (error && !videos) return <ErrorState message={error} retryLabel="Retry" onRetry={onRetry} />;

  return (
    <section aria-label="Creator videos">
      {videos && videos.length > 0 ? (
        <div className="fl-creator-media">
          {videos.map((video) => (
            <button
              key={video.id}
              className="fl-creator-media__item fl-creator-media__item--video"
              onClick={() => setPlaying(video)}
            >
              <span className="fl-creator-media__frame">
                <img src={video.thumbnailUrl ?? resolveUrl(video.url)} alt={video.title} />
              </span>
              <span className="fl-creator-media__title">{video.title}</span>
              <span className="fl-creator-media__meta">{formatViews(video.views)} views</span>
            </button>
          ))}
        </div>
      ) : (
        <EmptyState
          title="No videos yet"
          description="This creator hasn't shared any replays. Check back soon."
        />
      )}
      {playing ? (
        <div className="fl-creator-player" role="dialog" aria-label={playing.title}>
          <button className="fl-creator-player__scrim" aria-label="Close player" onClick={() => setPlaying(null)} />
          <div className="fl-creator-player__panel">
            <video
              src={resolveUrl(playing.url)}
              controls
              autoPlay
              className="fl-creator-player__video"
              playsInline
            />
            <Button variant="secondary" onClick={() => setPlaying(null)}>
              Close
            </Button>
          </div>
        </div>
      ) : null}
    </section>
  );
}

/** CRE-02 photo grid: square media tiles with a hover caption. */
export function CreatorPhotosTab({
  photos,
  loading,
  error,
  resolveUrl,
  onRetry,
}: {
  photos?: CreatorPhoto[];
  loading: boolean;
  error?: string;
  resolveUrl: (path: string) => string;
  onRetry: () => void;
}) {
  if (loading && !photos) return <Skeleton height={420} />;
  if (error && !photos) return <ErrorState message={error} retryLabel="Retry" onRetry={onRetry} />;

  return (
    <section aria-label="Creator photos">
      {photos && photos.length > 0 ? (
        <div className="fl-creator-media fl-creator-media--photos">
          {photos.map((photo) => (
            <a
              key={photo.id}
              className="fl-creator-media__item"
              href={resolveUrl(photo.url)}
              target="_blank"
              rel="noreferrer"
            >
              <img className="fl-creator-media__photo" src={resolveUrl(photo.url)} alt="Creator photo" />
            </a>
          ))}
        </div>
      ) : (
        <EmptyState
          title="No photos yet"
          description="This creator hasn't shared any photos."
        />
      )}
    </section>
  );
}
