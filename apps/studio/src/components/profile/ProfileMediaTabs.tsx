import { useRef } from 'react';
import { Upload } from 'lucide-react';
import type { CreatorPhoto, CreatorVideo } from '@friend-live/contracts';
import { Button, EmptyState } from '@friend-live/ui';
import { mediaUrl } from '../../api/client';

export interface MediaTabProps {
  loading: boolean;
  busy: 'video' | 'photo' | 'album' | null;
}

export interface VideosTabProps extends MediaTabProps {
  videos: CreatorVideo[];
  onUpload: (title: string, file: File) => Promise<boolean>;
  onRemove: (id: string) => Promise<void>;
}

export interface PhotosTabProps extends MediaTabProps {
  photos: CreatorPhoto[];
  onUpload: (files: FileList | null) => Promise<boolean>;
  onRemove: (id: string) => Promise<void>;
}

function formatViews(views: number): string {
  return views >= 1000 ? `${(views / 1000).toFixed(1)}K` : String(views);
}

function formatDuration(seconds?: number | null): string | null {
  if (!seconds || seconds < 1) return null;
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

function SkeletonGrid({ count }: { count: number }) {
  return (
    <div className="fl-creator-media" aria-hidden="true">
      {Array.from({ length: count }, (_, index) => (
        <div key={index} className="studio-profile-skeleton" />
      ))}
    </div>
  );
}

function PanelHead({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="studio-profile-tabpanel__head">
      <h2>{title}</h2>
      {children}
    </div>
  );
}

/** The Videos tab: published replays plus the uploader that adds to them. */
export function VideosTab({ videos, loading, busy, onUpload, onRemove }: VideosTabProps) {
  const input = useRef<HTMLInputElement>(null);

  return (
    <div className="studio-profile-tabpanel">
      <PanelHead title="Videos">
        <Button
          onClick={() => input.current?.click()}
          disabled={busy !== null}
          loading={busy === 'video'}
        >
          <Upload size={14} strokeWidth={2} aria-hidden="true" />
          {busy === 'video' ? 'Uploading…' : 'Upload video'}
        </Button>
        <input
          ref={input}
          type="file"
          accept="video/mp4,video/webm,video/quicktime"
          className="studio-profile-upload-input"
          aria-label="Video file"
          onChange={(event) => {
            const file = event.target.files?.[0];
            // The file name is the only title a single click can supply; the
            // rail above it is where a creator sets one deliberately.
            if (file) void onUpload(file.name.replace(/\.[^.]+$/, ''), file);
            event.target.value = '';
          }}
        />
      </PanelHead>

      {loading ? (
        <SkeletonGrid count={4} />
      ) : videos.length > 0 ? (
        <div className="fl-creator-media">
          {videos.map((video) => {
            const duration = formatDuration(video.durationSec);
            return (
              <div key={video.id} className="studio-profile-media-cell">
                <button
                  type="button"
                  className="fl-creator-media__item fl-creator-media__item--video"
                  onClick={() => window.open(mediaUrl(video.url), '_blank', 'noreferrer')}
                >
                  <span className="fl-creator-media__frame">
                    <img src={video.thumbnailUrl ?? mediaUrl(video.url)} alt="" />
                    {duration ? (
                      <span className="studio-profile-media-cell__badge">{duration}</span>
                    ) : null}
                  </span>
                  <span className="fl-creator-media__title">{video.title}</span>
                  <span className="fl-creator-media__meta">{formatViews(video.views)} views</span>
                </button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => void onRemove(video.id)}
                  aria-label={`Remove ${video.title}`}
                >
                  Remove
                </Button>
              </div>
            );
          })}
        </div>
      ) : (
        <EmptyState
          title="No videos yet"
          description="Upload a replay and it appears on your profile and in your rooms."
        />
      )}
    </div>
  );
}

/** The Photos tab: the square gallery plus a multi-file uploader. */
export function PhotosTab({ photos, loading, busy, onUpload, onRemove }: PhotosTabProps) {
  const input = useRef<HTMLInputElement>(null);

  return (
    <div className="studio-profile-tabpanel">
      <PanelHead title="Photos">
        <Button
          variant="secondary"
          onClick={() => input.current?.click()}
          disabled={busy !== null}
          loading={busy === 'photo'}
        >
          <Upload size={14} strokeWidth={2} aria-hidden="true" />
          {busy === 'photo' ? 'Uploading…' : 'Upload photos'}
        </Button>
        <input
          ref={input}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/heic"
          multiple
          className="studio-profile-upload-input"
          aria-label="Photo files"
          onChange={(event) => {
            void onUpload(event.target.files);
            event.target.value = '';
          }}
        />
      </PanelHead>

      {loading ? (
        <div className="fl-creator-media fl-creator-media--photos" aria-hidden="true">
          {Array.from({ length: 8 }, (_, index) => (
            <div key={index} className="studio-profile-skeleton" />
          ))}
        </div>
      ) : photos.length > 0 ? (
        <div className="fl-creator-media fl-creator-media--photos">
          {photos.map((photo) => (
            <div key={photo.id} className="studio-profile-media-cell">
              <img className="fl-creator-media__photo" src={mediaUrl(photo.url)} alt="" />
              <Button
                variant="ghost"
                size="sm"
                onClick={() => void onRemove(photo.id)}
                aria-label="Remove photo"
              >
                Remove
              </Button>
            </div>
          ))}
        </div>
      ) : (
        <EmptyState
          title="No photos yet"
          description="Upload a photo and it appears on your profile."
        />
      )}
    </div>
  );
}
