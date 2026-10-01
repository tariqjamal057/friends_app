import { HttpStatus, Injectable } from '@nestjs/common';
import type { FeedAudience } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.module';
import { AppError } from '../common/app-error';
import { ErrorCode } from '../common/error-codes';

const MEDIA_SHAPE = {
  id: true,
  creatorId: true,
  mediaUrl: true,
  mediaType: true,
  caption: true,
  audience: true,
  priceTokens: true,
  scheduledFor: true,
  viewCount: true,
  likeCount: true,
  publishedAt: true,
  createdAt: true,
} as const;

export interface CreateFeedPostInput {
  mediaUrl: string;
  mediaType: 'photo' | 'video';
  caption?: string;
  audience: FeedAudience;
  priceTokens?: number;
  scheduledFor?: string;
}

@Injectable()
export class CreatorFeedService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * The creator's own feed, newest first, optionally filtered by media type
   * or audience. Scheduled posts are included (the creator needs to see what
   * they queued) but flagged so the UI can badge them.
   */
  async mine(
    creatorId: string,
    opts: { page?: number; size?: number; mediaType?: 'photo' | 'video'; audience?: FeedAudience },
  ) {
    const take = Math.min(Math.max(opts.size ?? 24, 1), 60);
    const page = Math.max(opts.page ?? 1, 1);
    const where = {
      creatorId,
      ...(opts.mediaType ? { mediaType: opts.mediaType } : {}),
      ...(opts.audience ? { audience: opts.audience } : {}),
    };
    const [rows, total, views] = await Promise.all([
      this.prisma.creatorFeedPost.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * take,
        take,
        select: MEDIA_SHAPE,
      }),
      this.prisma.creatorFeedPost.count({ where }),
      this.prisma.creatorFeedPost.aggregate({ where, _sum: { viewCount: true } }),
    ]);
    return {
      items: rows,
      total,
      page,
      pageSize: take,
      pages: Math.max(1, Math.ceil(total / take)),
      totalViews: views._sum.viewCount ?? 0,
    };
  }

  /**
   * The public feed as a viewer sees it: only published posts, and only
   * those the viewer is entitled to. A scheduled post whose time has not
   * arrived is never returned, and a `paid` post is returned with its
   * price so the client can render the unlock gate.
   */
  async visibleTo(creatorId: string, viewerId: string | undefined) {
    const now = new Date();
    const [follower, membership] = viewerId
      ? await Promise.all([
          this.prisma.follow.findUnique({
            where: { followerId_creatorId: { followerId: viewerId, creatorId } },
          }),
          this.prisma.membership.findFirst({
            where: { userId: viewerId, plan: { creatorId }, status: 'active' },
            select: { id: true },
          }),
        ])
      : [null, null];

    const entitled: FeedAudience[] = ['public'];
    if (follower) entitled.push('followers');
    if (membership) entitled.push('fan_club', 'paid');

    return this.prisma.creatorFeedPost.findMany({
      where: {
        creatorId,
        audience: { in: entitled },
        OR: [{ publishedAt: { lte: now } }, { publishedAt: null, scheduledFor: null }],
      },
      orderBy: { createdAt: 'desc' },
      take: 30,
      select: MEDIA_SHAPE,
    });
  }

  async create(creatorId: string, input: CreateFeedPostInput) {
    // A scheduled post is dated by `scheduledFor` and stays unpublished
    // until that moment passes; an immediate post is stamped now.
    const scheduled = input.scheduledFor ? new Date(input.scheduledFor) : null;
    if (scheduled && Number.isNaN(scheduled.getTime())) {
      throw new AppError({
        status: HttpStatus.BAD_REQUEST,
        code: ErrorCode.VALIDATION_FAILED,
        detail: 'That schedule time could not be read.',
      });
    }
    const price = input.audience === 'paid' ? Math.max(0, input.priceTokens ?? 0) : 0;
    return this.prisma.creatorFeedPost.create({
      data: {
        creatorId,
        mediaUrl: input.mediaUrl,
        mediaType: input.mediaType,
        caption: input.caption?.trim() || null,
        audience: input.audience,
        priceTokens: price,
        scheduledFor: scheduled,
        publishedAt: scheduled ? null : new Date(),
      },
      select: MEDIA_SHAPE,
    });
  }

  async incrementViews(id: string) {
    return this.prisma.creatorFeedPost.update({
      where: { id },
      data: { viewCount: { increment: 1 } },
      select: { id: true, viewCount: true },
    });
  }

  async remove(creatorId: string, id: string) {
    // Scoped by creatorId in the where clause so a post id from another
    // creator is simply not found, rather than deleted.
    const removed = await this.prisma.creatorFeedPost.deleteMany({ where: { id, creatorId } });
    if (removed.count === 0) {
      throw new AppError({
        status: HttpStatus.NOT_FOUND,
        code: ErrorCode.NOT_FOUND,
        detail: 'That post no longer exists.',
      });
    }
    return { ok: true };
  }
}
