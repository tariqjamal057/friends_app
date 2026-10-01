import { useCallback, useEffect, useState } from 'react';
import type { CreatorAlbum, CreatorPhoto, CreatorVideo } from '@friend-live/contracts';
import { useToast } from '@friend-live/ui';
import { studioContentApi } from '../api/resources';
import { uploadFile } from '../api/client';

export interface ProfileMedia {
  videos: CreatorVideo[];
  photos: CreatorPhoto[];
  albums: CreatorAlbum[];
  loading: boolean;
  busy: 'video' | 'photo' | 'album' | null;
  error: string | null;
  reload: () => Promise<void>;
  addVideo: (title: string, file: File) => Promise<boolean>;
  addPhotos: (files: FileList | null) => Promise<boolean>;
  addAlbum: (name: string) => Promise<boolean>;
  removeVideo: (id: string) => Promise<void>;
  removePhoto: (id: string) => Promise<void>;
}

/**
 * The creator's media library — videos, photos and albums — behind one hook.
 *
 * Both the profile page and the "My content" console tab read from this, so a
 * video published from either place shows up in both without a second fetch
 * path or a stale cache. Files go to /uploads first; the API call that
 * follows only registers metadata against the returned URL.
 *
 * `creatorId` is the authenticated user's id — the media endpoints key on the
 * creator, not on a handle, so it resolves from `authApi.me()` upstream.
 */
export function useProfileMedia(creatorId: string | null): ProfileMedia {
  const { toast } = useToast();
  const [videos, setVideos] = useState<CreatorVideo[]>([]);
  const [photos, setPhotos] = useState<CreatorPhoto[]>([]);
  const [albums, setAlbums] = useState<CreatorAlbum[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<ProfileMedia['busy']>(null);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    if (!creatorId) return;
    setLoading(true);
    setError(null);
    try {
      const [nextVideos, nextPhotos, nextAlbums] = await Promise.all([
        studioContentApi.videos(creatorId),
        studioContentApi.photos(creatorId),
        studioContentApi.albums(creatorId),
      ]);
      setVideos(nextVideos);
      setPhotos(nextPhotos);
      setAlbums(nextAlbums);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load your media.');
    } finally {
      setLoading(false);
    }
  }, [creatorId]);

  useEffect(() => {
    if (!creatorId) {
      setLoading(false);
      return;
    }
    void reload();
  }, [creatorId, reload]);

  const fail = (e: unknown, fallback: string) =>
    toast(e instanceof Error ? e.message : fallback, 'error');

  const addVideo = useCallback(
    async (title: string, file: File) => {
      const trimmed = title.trim();
      if (!creatorId || !trimmed || !file) return false;
      setBusy('video');
      try {
        const url = await uploadFile(file);
        const created = await studioContentApi.addVideo({ title: trimmed, url });
        setVideos((prev) => [created, ...prev]);
        toast('Video published to your profile.', 'success');
        return true;
      } catch (e) {
        fail(e, 'Video upload failed.');
        return false;
      } finally {
        setBusy(null);
      }
    },
    [creatorId, toast],
  );

  const addPhotos = useCallback(
    async (files: FileList | null) => {
      if (!creatorId || !files || files.length === 0) return false;
      setBusy('photo');
      try {
        const created: CreatorPhoto[] = [];
        for (const file of Array.from(files)) {
          const url = await uploadFile(file);
          created.push(await studioContentApi.addPhoto({ url }));
        }
        setPhotos((prev) => [...created, ...prev]);
        toast(
          files.length === 1
            ? 'Photo published to your profile.'
            : 'Photos published to your profile.',
          'success',
        );
        return true;
      } catch (e) {
        fail(e, 'Photo upload failed.');
        return false;
      } finally {
        setBusy(null);
      }
    },
    [creatorId, toast],
  );

  const addAlbum = useCallback(
    async (name: string) => {
      const trimmed = name.trim();
      if (!creatorId || !trimmed) return false;
      setBusy('album');
      try {
        const created = await studioContentApi.addAlbum({ name: trimmed });
        setAlbums((prev) => [created, ...prev]);
        toast(`Album "${created.name}" created.`, 'success');
        return true;
      } catch (e) {
        fail(e, 'Could not create the album.');
        return false;
      } finally {
        setBusy(null);
      }
    },
    [creatorId, toast],
  );

  const removeVideo = useCallback(
    async (id: string) => {
      try {
        await studioContentApi.deleteVideo(id);
        setVideos((prev) => prev.filter((video) => video.id !== id));
        toast('Video removed.', 'success');
      } catch (e) {
        fail(e, 'Could not delete video.');
      }
    },
    [toast],
  );

  const removePhoto = useCallback(
    async (id: string) => {
      try {
        await studioContentApi.deletePhoto(id);
        setPhotos((prev) => prev.filter((photo) => photo.id !== id));
        toast('Photo removed.', 'success');
      } catch (e) {
        fail(e, 'Could not delete photo.');
      }
    },
    [toast],
  );

  return {
    videos,
    photos,
    albums,
    loading,
    busy,
    error,
    reload,
    addVideo,
    addPhotos,
    addAlbum,
    removeVideo,
    removePhoto,
  };
}
