import { Injectable } from '@nestjs/common';
import { HttpStatus } from '@nestjs/common';
import type { UserPreferences, UserPrivacy } from '@friend-live/contracts';
import { PrismaService } from '../prisma/prisma.module';
import { RedisService } from '../redis/redis.module';
import { parseTipAmounts, parseIdList } from '../studio/studio.service';
import { readCreatorGoal } from '../creator-goal/read-goal';
import { AppError } from '../common/app-error';
import { ErrorCode } from '../common/error-codes';

const PUBLIC_USER_SELECT = {
  id: true,
  email: true,
  phone: true,
  role: true,
  status: true,
  avatarUrl: true,
  displayName: true,
  createdAt: true,
} as const;

export const DEFAULT_PREFERENCES: UserPreferences = {
  autoplay: true,
  defaultQuality: 'auto',
  notifications: { live: true, gifts: true, messages: true, memberships: true },
};

export const DEFAULT_PRIVACY: UserPrivacy = {
  dmPolicy: 'everyone',
  showActivityStatus: true,
  showOnLiveDirectory: true,
};

const BLOCKS_KEY = (userId: string) => `blocks:${userId}`;

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
  ) {}

  async me(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        ...PUBLIC_USER_SELECT,
        bio: true,
        emailVerified: true,
        phoneVerified: true,
        twoFactorEnabled: true,
      },
    });
    if (!user) {
      throw new AppError({
        status: HttpStatus.NOT_FOUND,
        code: ErrorCode.USER_NOT_FOUND,
        detail: 'User not found.',
      });
    }
    return user;
  }

  async update(userId: string, input: { displayName?: string; bio?: string }) {
    const user = await this.prisma.user.update({
      where: { id: userId },
      data: { displayName: input.displayName, bio: input.bio },
      select: PUBLIC_USER_SELECT,
    });
    return user;
  }

  async publicProfile(id: string) {
    const [user, liveRoom] = await Promise.all([
      this.prisma.user.findUnique({
        where: { id },
        select: { ...PUBLIC_USER_SELECT, bio: true },
      }),
      this.prisma.room.findFirst({
        where: { creatorId: id, type: 'public', status: { in: ['live', 'paused'] } },
        select: { id: true },
      }),
    ]);
    if (!user) {
      throw new AppError({
        status: HttpStatus.NOT_FOUND,
        code: ErrorCode.USER_NOT_FOUND,
        detail: 'User not found.',
      });
    }
    return { ...user, liveRoomId: liveRoom?.id ?? null };
  }

  async creatorByHandle(handle: string, viewerId?: string) {
    const profile = await this.prisma.creatorProfile.findUnique({
      where: { handle },
      include: {
        user: { select: { id: true, status: true, avatarUrl: true } },
      },
    });
    if (!profile) {
      throw new AppError({
        status: HttpStatus.NOT_FOUND,
        code: ErrorCode.USER_NOT_FOUND,
        detail: 'Creator not found.',
      });
    }
    const [followerCount, isFollowing, liveRoom] = await Promise.all([
      this.prisma.follow.count({ where: { creatorId: profile.userId } }),
      viewerId
        ? this.prisma.follow.findUnique({
            where: { followerId_creatorId: { followerId: viewerId, creatorId: profile.userId } },
          })
        : Promise.resolve(null),
      this.prisma.room.findFirst({
        where: { creatorId: profile.userId, type: 'public', status: { in: ['live', 'paused'] } },
        select: { id: true },
      }),
    ]);
    const goal = await readCreatorGoal(this.prisma, profile);
    return {
      userId: profile.userId,
      displayName: profile.displayName,
      handle: profile.handle,
      bio: profile.bio,
      avatarUrl: profile.avatarUrl,
      bannerUrl: profile.bannerUrl,
      categories: profile.categories,
      subcategories: profile.subcategories,
      languages: profile.languages,
      country: profile.country,
      age: profile.age,
      ageGroup: profile.ageGroup,
      ethnicity: profile.ethnicity,
      bodyType: profile.bodyType,
      hairColor: profile.hairColor,
      eyeColor: profile.eyeColor,
      subculture: profile.subculture,
      interestedIn: profile.interestedIn,
      socialLinks: profile.socialLinks as unknown,
      privateShows: profile.privateShows,
      popular: profile.popular,
      verificationStatus: profile.verificationStatus,
      presence: profile.presence,
      liveRoomId: liveRoom?.id ?? null,
      followerCount,
      isFollowing: Boolean(isFollowing),
      goal,
    };
  }

  async sessionRates(id: string) {
    const rates = await this.prisma.creatorRates.findUnique({ where: { creatorId: id } });
    return {
      creatorId: id,
      voiceRatePerMinTokens: rates?.voiceRatePerMinTokens ?? 0,
      videoRatePerMinTokens: rates?.videoRatePerMinTokens ?? 0,
      giftsEnabled: rates?.giftsEnabled ?? true,
      customTipAmounts: parseTipAmounts(rates?.customTipAmounts),
      /** Admin-defined sticker ids the creator selected; null => all active. */
      enabledGiftIds: rates?.enabledGiftIds ? parseIdList(rates.enabledGiftIds) : null,
    };
  }

  async followers(id: string, cursor?: string) {
    const items = await this.prisma.follow.findMany({
      where: { creatorId: id },
      take: 20,
      skip: cursor ? 1 : 0,
      cursor: cursor ? { followerId_creatorId: { followerId: cursor, creatorId: id } } : undefined,
      orderBy: { createdAt: 'desc' },
      include: { follower: { select: PUBLIC_USER_SELECT } },
    });
    return {
      items: items.map((f) => f.follower),
      nextCursor: items.length === 20 ? items[items.length - 1]!.followerId : null,
    };
  }

  async following(id: string, cursor?: string) {
    const items = await this.prisma.follow.findMany({
      where: { followerId: id },
      take: 20,
      skip: cursor ? 1 : 0,
      cursor: cursor ? { followerId_creatorId: { followerId: id, creatorId: cursor } } : undefined,
      orderBy: { createdAt: 'desc' },
      include: { creator: { select: PUBLIC_USER_SELECT } },
    });
    return {
      items: items.map((f) => f.creator),
      nextCursor: items.length === 20 ? items[items.length - 1]!.creatorId : null,
    };
  }

  async follow(followerId: string, targetId: string) {
    if (followerId === targetId) {
      throw new AppError({
        status: HttpStatus.BAD_REQUEST,
        code: ErrorCode.CANNOT_FOLLOW_SELF,
        detail: 'You cannot follow yourself.',
      });
    }
    const target = await this.prisma.user.findUnique({ where: { id: targetId } });
    if (!target) {
      throw new AppError({
        status: HttpStatus.NOT_FOUND,
        code: ErrorCode.USER_NOT_FOUND,
        detail: 'User not found.',
      });
    }
    try {
      await this.prisma.follow.create({
        data: { followerId, creatorId: targetId },
      });
    } catch {
      throw new AppError({
        status: HttpStatus.CONFLICT,
        code: ErrorCode.ALREADY_FOLLOWING,
        detail: 'You are already following this user.',
      });
    }
    return { ok: true };
  }

  async unfollow(followerId: string, targetId: string) {
    try {
      await this.prisma.follow.delete({
        where: { followerId_creatorId: { followerId, creatorId: targetId } },
      });
    } catch {
      throw new AppError({
        status: HttpStatus.CONFLICT,
        code: ErrorCode.NOT_FOLLOWING,
        detail: 'You are not following this user.',
      });
    }
    return { ok: true };
  }

  // --- Phase 3: blocks ---

  async block(blockerId: string, targetId: string, reason?: string) {
    if (blockerId === targetId) {
      throw new AppError({ status: HttpStatus.BAD_REQUEST, code: ErrorCode.CANNOT_BLOCK_SELF, detail: 'You cannot block yourself.' });
    }
    const target = await this.prisma.user.findUnique({ where: { id: targetId }, select: { role: true } });
    if (!target) {
      throw new AppError({ status: HttpStatus.NOT_FOUND, code: ErrorCode.USER_NOT_FOUND, detail: 'User not found.' });
    }
    if (['admin', 'moderator'].includes(target.role)) {
      throw new AppError({ status: HttpStatus.FORBIDDEN, code: ErrorCode.FORBIDDEN, detail: 'Staff accounts cannot be blocked.' });
    }
    const existing = await this.prisma.block.findUnique({
      where: { blockerId_blockedId: { blockerId, blockedId: targetId } },
    });
    if (existing) {
      throw new AppError({ status: HttpStatus.CONFLICT, code: ErrorCode.ALREADY_BLOCKED, detail: 'User is already blocked.' });
    }
    await this.prisma.block.create({ data: { blockerId, blockedId: targetId, reason } });
    await this.redis.client.sadd(BLOCKS_KEY(blockerId), targetId);
    return { ok: true };
  }

  async unblock(blockerId: string, targetId: string) {
    const deleted = await this.prisma.block.deleteMany({ where: { blockerId, blockedId: targetId } });
    if (deleted.count === 0) {
      throw new AppError({ status: HttpStatus.CONFLICT, code: ErrorCode.NOT_BLOCKED, detail: 'User is not blocked.' });
    }
    await this.redis.client.srem(BLOCKS_KEY(blockerId), targetId);
    return { ok: true };
  }

  async blocked(userId: string, cursor?: string) {
    const items = await this.prisma.block.findMany({
      where: { blockerId: userId },
      take: 20,
      skip: cursor ? 1 : 0,
      cursor: cursor ? { blockerId_blockedId: { blockerId: userId, blockedId: cursor } } : undefined,
      orderBy: { createdAt: 'desc' },
      include: {
        blocked: { select: { id: true, displayName: true, avatarUrl: true, creatorProfile: { select: { handle: true } } } },
      },
    });
    return {
      items: items.map((b) => ({
        id: b.blocked.id,
        displayName: b.blocked.displayName,
        handle: b.blocked.creatorProfile?.handle ?? null,
        avatarUrl: b.blocked.avatarUrl,
        blockedAt: b.createdAt.toISOString(),
        reason: b.reason,
      })),
      nextCursor: items.length === 20 ? items[items.length - 1]!.blockedId : null,
    };
  }

  /** Redis-backed check: has `a` blocked `b`? */
  async hasBlocked(a: string, b: string): Promise<boolean> {
    return Boolean(await this.redis.client.sismember(BLOCKS_KEY(a), b));
  }

  /** True when either side of the pair has blocked the other. */
  async areBlockedEitherWay(a: string, b: string): Promise<boolean> {
    const [ab, ba] = await Promise.all([this.hasBlocked(a, b), this.hasBlocked(b, a)]);
    return ab || ba;
  }

  // --- Phase 3: preferences & privacy ---

  async preferences(userId: string): Promise<UserPreferences> {
    const user = await this.prisma.user.findUnique({ where: { id: userId }, select: { preferences: true } });
    return this.mergePreferences(user?.preferences);
  }

  async updatePreferences(
    userId: string,
    input: {
      autoplay?: boolean;
      defaultQuality?: 'auto' | '720p' | '480p';
      notifications?: Partial<UserPreferences['notifications']>;
    },
  ): Promise<UserPreferences> {
    const current = await this.preferences(userId);
    const merged: UserPreferences = {
      ...current,
      ...input,
      notifications: { ...current.notifications, ...(input.notifications ?? {}) },
    };
    await this.prisma.user.update({ where: { id: userId }, data: { preferences: merged as object } });
    return merged;
  }

  async privacy(userId: string): Promise<UserPrivacy> {
    const user = await this.prisma.user.findUnique({ where: { id: userId }, select: { privacy: true } });
    return this.mergePrivacy(user?.privacy);
  }

  async updatePrivacy(userId: string, input: Partial<UserPrivacy>): Promise<UserPrivacy> {
    const current = await this.privacy(userId);
    const merged: UserPrivacy = { ...current, ...input };
    await this.prisma.user.update({ where: { id: userId }, data: { privacy: merged as object } });
    return merged;
  }

  private mergePreferences(raw: unknown): UserPreferences {
    if (!raw || typeof raw !== 'object') return DEFAULT_PREFERENCES;
    const r = raw as Partial<UserPreferences>;
    return {
      autoplay: r.autoplay ?? DEFAULT_PREFERENCES.autoplay,
      defaultQuality: r.defaultQuality ?? DEFAULT_PREFERENCES.defaultQuality,
      notifications: { ...DEFAULT_PREFERENCES.notifications, ...(r.notifications ?? {}) },
    };
  }

  private mergePrivacy(raw: unknown): UserPrivacy {
    if (!raw || typeof raw !== 'object') return DEFAULT_PRIVACY;
    const r = raw as Partial<UserPrivacy>;
    return {
      dmPolicy: r.dmPolicy ?? DEFAULT_PRIVACY.dmPolicy,
      showActivityStatus: r.showActivityStatus ?? DEFAULT_PRIVACY.showActivityStatus,
      showOnLiveDirectory: r.showOnLiveDirectory ?? DEFAULT_PRIVACY.showOnLiveDirectory,
    };
  }
}
