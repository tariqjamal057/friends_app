import { useRef, useState } from 'react';
import { Images, Upload, X } from 'lucide-react';
import type { CreatorAlbum, CreatorPhoto } from '@friend-live/contracts';
import { Button } from '@friend-live/ui';
import { mediaUrl } from '../../api/client';

export interface MediaRailProps {
  albums: CreatorAlbum[];
  photos: CreatorPhoto[];
  busy: 'video' | 'photo' | 'album' | null;
  onUploadVideo: (title: string, file: File) => Promise<boolean>;
  onCreateAlbum: (name: string) => Promise<boolean>;
  onManage: () => void;
}

/**
 * The rail beside the profile: a video uploader and the album shelf.
 *
 * Album covers are not stored on the album row — `CreatorAlbum` only carries a
 * `photoCount` — so each tile borrows the first photo filed under it. An
 * album with no photos yet gets the brand wash rather than a broken image.
 */
export function MediaRail({
  albums,
  photos,
  busy,
  onUploadVideo,
  onCreateAlbum,
  onManage,
}: MediaRailProps) {
  const videoInput = useRef<HTMLInputElement>(null);
  const [videoTitle, setVideoTitle] = useState('');
  const [naming, setNaming] = useState(false);
  const [albumName, setAlbumName] = useState('');

  // `coverUrl` is declared on the contract but has no column behind it, so in
  // practice it arrives undefined and the tile falls back to the first photo
  // filed under the album. An album with neither gets the brand wash.
  const coverFor = (album: CreatorAlbum) =>
    album.coverUrl ?? photos.find((photo) => photo.albumId === album.id)?.url ?? null;

  async function onVideoPicked(files: FileList | null) {
    const file = files?.[0];
    if (!file) return;
    if (!videoTitle.trim()) {
      // Title is required by the API and there is no room for it on the rail,
      // so fall back to the file name rather than blocking the upload.
      setVideoTitle(file.name.replace(/\.[^.]+$/, ''));
    }
    const title = videoTitle.trim() || file.name.replace(/\.[^.]+$/, '');
    if (await onUploadVideo(title, file)) setVideoTitle('');
  }

  async function createAlbum() {
    if (await onCreateAlbum(albumName)) {
      setAlbumName('');
      setNaming(false);
    }
  }

  return (
    <>
      <article className="studio-profile-panel">
        <div className="studio-profile-panel__head">
          <h2 className="studio-profile-panel__title">Videos</h2>
          <button type="button" className="studio-profile-panel__link" onClick={onManage}>
            Manage
          </button>
        </div>
        <div className="studio-profile-panel__body">
          <button
            type="button"
            className="studio-profile-drop studio-profile-drop--rail"
            disabled={busy !== null}
            onClick={() => videoInput.current?.click()}
          >
            <Upload size={20} strokeWidth={1.8} aria-hidden="true" />
            <span>{busy === 'video' ? 'Uploading…' : 'Upload video'}</span>
          </button>
          <input
            ref={videoInput}
            type="file"
            accept="video/mp4,video/webm,video/quicktime"
            className="studio-profile-upload-input"
            aria-label="Video file"
            onChange={(event) => {
              void onVideoPicked(event.target.files);
              event.target.value = '';
            }}
          />
          <label className="studio-profile-rail-title">
            <span className="fl-label">Video title</span>
            <input
              className="fl-input"
              value={videoTitle}
              placeholder="Evening chai chat replay"
              onChange={(event) => setVideoTitle(event.target.value)}
            />
          </label>
        </div>
      </article>

      <article className="studio-profile-panel">
        <div className="studio-profile-panel__head">
          <h2 className="studio-profile-panel__title">
            Albums <span className="studio-profile-panel__count">{albums.length}</span>
          </h2>
          <button type="button" className="studio-profile-panel__link" onClick={onManage}>
            Manage
          </button>
        </div>
        <div className="studio-profile-panel__body">
          <div className="studio-profile-albums">
            {naming ? (
              <div className="studio-profile-album-new">
                <input
                  className="fl-input"
                  value={albumName}
                  maxLength={60}
                  autoFocus
                  placeholder="Album name"
                  aria-label="Album name"
                  onChange={(event) => setAlbumName(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') void createAlbum();
                    if (event.key === 'Escape') setNaming(false);
                  }}
                />
                <div className="studio-profile-album-new__actions">
                  <Button size="sm" loading={busy === 'album'} onClick={() => void createAlbum()}>
                    Create
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => {
                      setNaming(false);
                      setAlbumName('');
                    }}
                    aria-label="Cancel album"
                  >
                    <X size={14} strokeWidth={2} aria-hidden="true" />
                  </Button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                className="studio-profile-drop studio-profile-drop--rail"
                disabled={busy !== null}
                onClick={() => setNaming(true)}
              >
                <Images size={17} strokeWidth={1.8} aria-hidden="true" />
                <span>Create album</span>
              </button>
            )}

            {albums.map((album) => {
              const cover = coverFor(album);
              return (
                <div key={album.id} className="studio-profile-album">
                  <div className="studio-profile-album__cover">
                    {cover ? (
                      <img src={mediaUrl(cover)} alt="" />
                    ) : (
                      <span className="studio-profile-album__empty" aria-hidden="true">
                        <Images size={18} strokeWidth={1.6} />
                      </span>
                    )}
                    {album.visibility === 'public' ? (
                      <span className="studio-profile-album__badge">Free</span>
                    ) : null}
                  </div>
                  <p className="studio-profile-album__name">{album.name}</p>
                  <p className="studio-profile-album__meta">
                    {album.visibility} · {album.photoCount}{' '}
                    {album.photoCount === 1 ? 'photo' : 'photos'}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      </article>
    </>
  );
}
