import { HttpStatus, Injectable } from '@nestjs/common';
import type {
  CreatorPhoto,
  CreatorVideo,
  CreatorAlbum,
  CreateCreatorVideoInput,
  CreateCreatorPhotoInput,
  CreateCreatorAlbumInput,
  MediaVisibility,
} from '@friend-live/contracts';
import { PrismaService } from '../prisma/prisma.module';
import { AppError } from '../common/app-error';
import { ErrorCode } from '../common/error-codes';

type VideoRow = {
  id: string;
  creatorId: string;
  title: string;
  url: string;
  thumbnailUrl: string | null;
  durationSec: number | null;
  views: number;
  visibility: string;
  createdAt: Date;
};

type PhotoRow = {
  id: string;
  creatorId: string;
  albumId: string | null;
  url: string;
  visibility: string;
  createdAt: Date;
};

type AlbumRow = {
  id: string;
  creatorId: string;
  name: string;
  visibility: string;
  createdAt: Date;
  photos: Array<{ id: string }>;
};

type VisibilityRow = {
  visibility: string;
  createdAt: Date;
};

const VISIBILITIES: MediaVisibility[] = ['public', 'followers', 'members'];

export function toVisibility(visibility: string): MediaVisibility {
  return VISIBILITIES.includes(visibility as MediaVisibility)
    ? (visibility as MediaVisibility)
    : 'public';
}

export function toVideo(row: VideoRow): CreatorVideo {
  return {
    id: row.id,
    creatorId: row.creatorId,
    title: row.title,
    url: row.url,
    thumbnailUrl: row.thumbnailUrl,
    durationSec: row.durationSec,
    views: row.views,
    visibility: toVisibility(row.visibility),
    createdAt: row.createdAt.toISOString(),
  };
}

export function toPhoto(row: PhotoRow): CreatorPhoto {
  return {
    id: row.id,
    creatorId: row.creatorId,
    albumId: row.albumId,
    url: row.url,
    visibility: toVisibility(row.visibility),
    createdAt: row.createdAt.toISOString(),
  };
}

export function toAlbum(row: AlbumRow & VisibilityRow): CreatorAlbum {
  return {
    id: row.id,
    creatorId: row.creatorId,
    name: row.name,
    visibility: toVisibility(row.visibility),
    createdAt: row.createdAt.toISOString(),
    photoCount: Array.isArray(row.photos) ? row.photos.length : 0,
  };
}

/**
 * Listing rules (CRE-02): players who own the profile or a follow relationship
 * see follower-gated media; everyone else only sees `public` items.
 */
@Injectable()
export class CreatorContentService {
  constructor(private readonly prisma: PrismaService) {}

  async videos(creatorId: string, viewerId?: string): Promise<CreatorVideo[]> {
    const rows = await this.prisma.creatorVideo.findMany({
      where: { creatorId, ...(await this.visibilityFilter(creatorId, viewerId)) },
      orderBy: { createdAt: 'desc' },
    });
    return rows.map((row) => toVideo(row));
  }

  async photos(creatorId: string, viewerId?: string): Promise<CreatorPhoto[]> {
    const rows = await this.prisma.creatorPhoto.findMany({
      where: { creatorId, ...(await this.visibilityFilter(creatorId, viewerId)) },
      orderBy: { createdAt: 'desc' },
    });
    return rows.map((row) => toPhoto(row));
  }

  async albums(creatorId: string, viewerId?: string): Promise<CreatorAlbum[]> {
    const rows = await this.prisma.creatorAlbum.findMany({
      where: { creatorId, ...(await this.visibilityFilter(creatorId, viewerId)) },
      include: { photos: { select: { id: true } } },
      orderBy: { createdAt: 'desc' },
    });
    return rows.map((row) => toAlbum(row));
  }

  async createVideo(creatorId: string, input: CreateCreatorVideoInput): Promise<CreatorVideo> {
    const row = await this.prisma.creatorVideo.create({
      data: {
        creatorId,
        title: input.title,
        url: input.url,
        thumbnailUrl: input.thumbnailUrl ?? null,
        durationSec: input.durationSec ?? null,
        visibility: input.visibility ?? 'public',
      },
    });
    return toVideo(row);
  }

  async createPhoto(creatorId: string, input: CreateCreatorPhotoInput): Promise<CreatorPhoto> {
    if (input.albumId) {
      await this.guardAlbumOwner(creatorId, input.albumId);
    }
    const row = await this.prisma.creatorPhoto.create({
      data: {
        creatorId,
        albumId: input.albumId ?? null,
        url: input.url,
        visibility: input.visibility ?? 'public',
      },
    });
    return toPhoto(row);
  }

  async createAlbum(creatorId: string, input: CreateCreatorAlbumInput): Promise<CreatorAlbum> {
    const row = await this.prisma.creatorAlbum.create({
      data: {
        creatorId,
        name: input.name,
        visibility: input.visibility ?? 'public',
      },
      include: { photos: { select: { id: true } } },
    });
    return toAlbum(row);
  }

  async deleteVideo(creatorId: string, videoId: string): Promise<{ ok: boolean }> {
    const row = await this.prisma.creatorVideo.findUnique({ where: { id: videoId } });
    this.guardOwned(row, creatorId);
    await this.prisma.creatorVideo.delete({ where: { id: videoId } });
    return { ok: true };
  }

  async deletePhoto(creatorId: string, photoId: string): Promise<{ ok: boolean }> {
    const row = await this.prisma.creatorPhoto.findUnique({ where: { id: photoId } });
    this.guardOwned(row, creatorId);
    await this.prisma.creatorPhoto.delete({ where: { id: photoId } });
    return { ok: true };
  }

  async incrementVideoViews(videoId: string): Promise<{ ok: boolean }> {
    await this.prisma.creatorVideo.updateMany({
      where: { id: videoId },
      data: { views: { increment: 1 } },
    });
    return { ok: true };
  }

  private guardOwned(row: { creatorId: string } | null, creatorId: string) {
    if (!row) {
      throw new AppError({
        status: HttpStatus.NOT_FOUND,
        code: ErrorCode.NOT_FOUND,
        detail: 'Content not found.',
      });
    }
    if (row.creatorId !== creatorId) {
      throw new AppError({
        status: HttpStatus.FORBIDDEN,
        code: ErrorCode.FORBIDDEN,
        detail: 'You do not own this content.',
      });
    }
  }

  private async guardAlbumOwner(creatorId: string, albumId: string) {
    const album = await this.prisma.creatorAlbum.findUnique({ where: { id: albumId } });
    this.guardOwned(album, creatorId);
  }

  private async visibilityFilter(
    creatorId: string,
    viewerId?: string,
  ): Promise<{ visibility: string } | Record<string, never>> {
    if (viewerId && viewerId !== creatorId) {
      const follows = await this.prisma.follow.findUnique({
        where: { followerId_creatorId: { followerId: viewerId, creatorId } },
      });
      if (follows) {
        // Followed: no extra filter — public + followers items are both allowed.
        return {};
      }
    }
    if (viewerId === creatorId) {
      // Owner sees everything (including members-only uploads).
      return {} as Record<string, never>;
    }
    return { visibility: 'public' };
  }
}
