/** Visibility of a creator's media item — spec'd in the app contract panels. */
export type MediaVisibility = 'public' | 'followers' | 'members';

/** A short VOD uploaded by a creator (shown on the Videos profile tab). */
export interface CreatorVideo {
  id: string;
  creatorId: string;
  title: string;
  url: string;
  thumbnailUrl?: string | null;
  durationSec?: number | null;
  views: number;
  visibility: MediaVisibility;
  createdAt: string;
}

/** A single photo in a creator's gallery (shown on the Photos profile tab). */
export interface CreatorPhoto {
  id: string;
  creatorId: string;
  albumId?: string | null;
  url: string;
  visibility: MediaVisibility;
  createdAt: string;
}

/** Optional grouping of creator photos. */
export interface CreatorAlbum {
  id: string;
  creatorId: string;
  name: string;
  visibility: MediaVisibility;
  coverUrl?: string | null;
  photoCount?: number;
  createdAt: string;
}

/** Studio upload inputs (persisted after the file has been POSTed to /uploads). */
export interface CreateCreatorVideoInput {
  title: string;
  url: string;
  thumbnailUrl?: string;
  durationSec?: number;
  visibility?: MediaVisibility;
}

export interface CreateCreatorPhotoInput {
  url: string;
  albumId?: string;
  visibility?: MediaVisibility;
}

export interface CreateCreatorAlbumInput {
  name: string;
  visibility?: MediaVisibility;
}
