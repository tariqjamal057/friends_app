import { useEffect, useState } from 'react';
import { Button, EmptyState, ErrorState, Input, PageHeader, Skeleton, useToast } from '@friend-live/ui';
import type { CreatorPhoto, CreatorVideo } from '@friend-live/contracts';
import { authApi, studioContentApi } from '../api/resources';
import { mediaUrl, uploadFile } from '../api/client';
import { useApi } from '../lib/useApi';

/**
 * Studio "My content" tab (the CRE-02 reverse side): upload VOD videos and
 * photos to the creator gallery, mirroring the reference "Upload Video /
 * Upload Photo" cards. Files go to /uploads; metadata is then registered.
 */
export function MediaPage() {
  const { data: me, loading: profileLoading } = useApi(() => authApi.me());
  const creatorId = me?.id ?? null;
  const { toast } = useToast();
  const [videos, setVideos] = useState<CreatorVideo[] | null>(null);
  const [photos, setPhotos] = useState<CreatorPhoto[] | null>(null);
  const [videoTitle, setVideoTitle] = useState('');
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    if (!creatorId) return;
    void (async () => {
      setLoadError(null);
      try {
        const [videoList, photoList] = await Promise.all([
          studioContentApi.videos(creatorId),
          studioContentApi.photos(creatorId),
        ]);
        setVideos(videoList);
        setPhotos(photoList);
      } catch (e) {
        setLoadError(e instanceof Error ? e.message : 'Could not load media.');
      }
    })();
  }, [creatorId, uploading]);

  async function addVideo() {
    if (!creatorId || !videoFile) return;
    if (!videoTitle.trim()) {
      toast('Give the video a title first.', 'error');
      return;
    }
    setUploading(true);
    try {
      const url = await uploadFile(videoFile);
      await studioContentApi.addVideo({ title: videoTitle.trim(), url });
      setVideoTitle('');
      setVideoFile(null);
      toast('Video published to your profile.', 'success');
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Upload failed.', 'error');
    } finally {
      setUploading(false);
    }
  }

  async function addPhotos(files: FileList | null) {
    if (!creatorId || !files || files.length === 0) return;
    setUploading(true);
    try {
      for (const file of Array.from(files)) {
        const url = await uploadFile(file);
        await studioContentApi.addPhoto({ url });
      }
      toast('Photos published to your profile.', 'success');
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Upload failed.', 'error');
    } finally {
      setUploading(false);
    }
  }

  async function removeVideo(id: string) {
    if (!creatorId) return;
    try {
      await studioContentApi.deleteVideo(id);
      setVideos((prev) => (prev ?? []).filter((v) => v.id !== id));
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Could not delete video.', 'error');
    }
  }

  async function removePhoto(id: string) {
    if (!creatorId) return;
    try {
      await studioContentApi.deletePhoto(id);
      setPhotos((prev) => (prev ?? []).filter((p) => p.id !== id));
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Could not delete photo.', 'error');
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

      {loadError ? <ErrorState message={loadError} retryLabel="Reload" onRetry={() => setLoadError(null)} /> : null}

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
            <Button loading={uploading} disabled={!videoFile} onClick={() => void addVideo()}>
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
            disabled={uploading}
            onChange={(e) => void addPhotos(e.target.files)}
            aria-label="Photo files"
          />
          {photos && photos.length > 0 ? (
            <div className="fl-creator-media fl-creator-media--photos">
              {photos.map((photo) => (
                <div key={photo.id} className="fl-creator-media__item">
                  <img className="fl-creator-media__photo" src={mediaUrl(photo.url)} alt="Profile photo" />
                  <Button
                    variant="ghost"
                    size="sm"
                    loading={uploading}
                    onClick={() => void removePhoto(photo.id)}
                  >
                    Remove
                  </Button>
                </div>
              ))}
            </div>
          ) : (
            <EmptyState title="No photos yet" description="Upload your first photos to appear on your profile." />
          )}
        </div>
      </article>

      <article className="fl-card">
        <div className="fl-card__body fl-stack">
          <h2 className="fl-card__title">Published videos</h2>
          {profileLoading ? (
            <Skeleton height={120} />
          ) : videos && videos.length > 0 ? (
            <div className="fl-stack">
              {videos.map((video) => (
                <div key={video.id} className="fl-toolbar" style={{ padding: 'var(--fl-space-2) 0' }}>
                  <div>
                    <strong>{video.title}</strong>
                    <div className="fl-muted" style={{ fontSize: 'var(--fl-font-sm)' }}>
                      {video.views} views
                    </div>
                  </div>
                  <Button variant="ghost" size="sm" onClick={() => void removeVideo(video.id)}>
                    Remove
                  </Button>
                </div>
              ))}
            </div>
          ) : (
            <EmptyState title="No videos yet" description="Publish a video and it appears on your profile Videos tab." />
          )}
        </div>
      </article>
    </div>
  );
}
