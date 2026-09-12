import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { HttpStatus } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type { RoomType, UserRole } from '@friend-live/contracts';
import { PrismaService } from '../prisma/prisma.module';
import { MediaService } from '../media/media.service';
import { RedisService } from '../redis/redis.module';
import { LedgerService } from '../wallet/ledger.service';
import { PresenceService } from '../presence/presence.module';
import { LiveModeService } from '../live-mode/live-mode.service';
import { AppError } from '../common/app-error';
import { ErrorCode } from '../common/error-codes';
import { InternalEvent } from '../common/events';

export interface CreateStreamInput {
  title?: string;
  description?: string;
  categoryId?: string;
  language?: string;
  type?: RoomType;
  priceTokens?: number;
}

const ROOM_INCLUDE = {
  creator: {
    select: {
      id: true,
      email: true,
      phone: true,
      role: true,
      status: true,
      avatarUrl: true,
      displayName: true,
      createdAt: true,
      creatorProfile: { select: { handle: true, displayName: true, presence: true } },
    },
  },
  category: true,
  subcategory: true,
} as const;

export interface DiscoverQuery {
  cursor?: string;
  category?: string;
  subcategory?: string;
  sort?: string;
  language?: string;
  maxPrice?: number;
  live?: boolean;
  country?: string;
  ageGroup?: string;
  ethnicity?: string;
  bodyType?: string;
  hairColor?: string;
  privateShows?: boolean;
  popular?: boolean;
}

@Injectable()
export class StreamsService implements OnModuleInit, OnModuleDestroy {
  private scheduler?: NodeJS.Timeout;
  private reconciler?: NodeJS.Timeout;

  constructor(
    private readonly prisma: PrismaService,
    private readonly media: MediaService,
    private readonly redis: RedisService,
    private readonly ledger: LedgerService,
    private readonly events: EventEmitter2,
    private readonly presence: PresenceService,
    private readonly liveMode: LiveModeService,
  ) {}

  onModuleInit() {
    this.scheduler = setInterval(() => {
      void this.activateDueGroups();
    }, 10_000);
    this.reconciler = setInterval(() => {
      void this.recoverRooms();
    }, 30_000);
  }

  onModuleDestroy() {
    if (this.scheduler) clearInterval(this.scheduler);
    if (this.reconciler) clearInterval(this.reconciler);
  }

  async live() {
    const rooms = await this.prisma.room.findMany({
      where: { status: { in: ['live', 'paused'] }, type: 'public' },
      orderBy: { currentParticipants: 'desc' },
      include: ROOM_INCLUDE,
    });
    return rooms.map((r) => this.serialize(r));
  }

  async discover(query: DiscoverQuery = {}) {
    const where: Prisma.RoomWhereInput = { type: 'public' };
    where.status = query.live ? { in: ['live', 'paused'] } : { in: ['live', 'paused', 'ended'] };

    const profileFilters: Prisma.CreatorProfileWhereInput[] = [];
    if (query.language) {
      profileFilters.push({ languages: { has: query.language } });
    }
    if (query.country) profileFilters.push({ country: query.country });
    if (query.ageGroup) profileFilters.push({ ageGroup: query.ageGroup });
    if (query.ethnicity) profileFilters.push({ ethnicity: query.ethnicity });
    if (query.bodyType) profileFilters.push({ bodyType: query.bodyType });
    if (query.hairColor) profileFilters.push({ hairColor: query.hairColor });
    if (query.privateShows !== undefined) profileFilters.push({ privateShows: query.privateShows });
    if (query.popular !== undefined) profileFilters.push({ popular: query.popular });
    if (profileFilters.length > 0) {
      where.creator = { creatorProfile: { AND: profileFilters } };
    }

    if (query.maxPrice !== undefined) {
      where.priceTokens = { lte: query.maxPrice };
    }

    let upcoming: Awaited<ReturnType<StreamsService['upcomingFor']>> = [];
    if (query.subcategory) {
      const sub = await this.prisma.subcategory.findUnique({ where: { slug: query.subcategory } });
      if (!sub) {
        throw new AppError({ status: HttpStatus.NOT_FOUND, code: ErrorCode.NOT_FOUND, detail: 'Subcategory not found.' });
      }
      where.OR = [
        { subcategoryId: sub.id },
        { creator: { creatorProfile: { subcategories: { has: sub.slug } } } },
      ];
      upcoming = await this.upcomingFor({ subcategories: { has: sub.slug } });
    } else if (query.category) {
      const cat = await this.prisma.category.findUnique({ where: { slug: query.category } });
      if (!cat) {
        throw new AppError({ status: HttpStatus.NOT_FOUND, code: ErrorCode.NOT_FOUND, detail: 'Category not found.' });
      }
      where.OR = [
        { categoryId: cat.id },
        { creator: { creatorProfile: { categories: { has: cat.slug } } } },
      ];
      upcoming = await this.upcomingFor({ categories: { has: cat.slug } });
    }

    const sort = query.sort ?? 'viewers';
    if (sort === 'trending') {
      // Heuristic trending within the filtered set (bounded fetch, no cursor).
      const hourAgo = new Date(Date.now() - 60 * 60 * 1000);
      const rooms = await this.prisma.room.findMany({
        where,
        include: ROOM_INCLUDE,
        take: 100,
        orderBy: [{ status: 'asc' }, { currentParticipants: 'desc' }],
      });
      const ids = rooms.map((r) => r.id);
      const [joins, gifts] = await Promise.all([
        this.prisma.roomParticipant.groupBy({
          by: ['roomId'],
          where: { roomId: { in: ids }, joinedAt: { gte: hourAgo }, leftAt: null },
          _count: { roomId: true },
        }),
        this.prisma.gift.groupBy({
          by: ['roomId'],
          where: { roomId: { in: ids }, createdAt: { gte: hourAgo } },
          _count: { roomId: true },
          _sum: { amountTokens: true },
        }),
      ]);
      const joinMap = new Map(joins.map((j) => [j.roomId, j._count.roomId]));
      const giftMap = new Map(gifts.map((g) => [g.roomId, (g._count.roomId ?? 0) + Math.ceil((g._sum.amountTokens ?? 0) / 10)]));
      const ranked = rooms
        .map((r) => ({ room: r, score: r.currentParticipants * 2 + (joinMap.get(r.id) ?? 0) + (giftMap.get(r.id) ?? 0) }))
        .sort((a, b) => b.score - a.score);
      return {
        items: ranked.map(({ room }) => this.serialize(room)),
        nextCursor: null,
        upcoming,
      };
    }

    const orderBy: Prisma.RoomOrderByWithRelationInput[] =
      sort === 'newest'
        ? [{ startedAt: 'desc' }]
        : sort === 'price_low'
          ? [{ priceTokens: 'asc' }]
          : sort === 'price_high'
            ? [{ priceTokens: 'desc' }]
            : [{ status: 'asc' }, { currentParticipants: 'desc' }];

    const rooms = await this.prisma.room.findMany({
      where,
      take: 20,
      skip: query.cursor ? 1 : 0,
      cursor: query.cursor ? { id: query.cursor } : undefined,
      orderBy,
      include: ROOM_INCLUDE,
    });
    return {
      items: rooms.map((r) => this.serialize(r)),
      nextCursor: rooms.length === 20 ? rooms[rooms.length - 1]!.id : null,
      upcoming,
    };
  }

  /**
   * Homepage feed grouped by category — each section renders two rows of
   * cards on the client, then the next category starts. Without a `category`
   * param it returns the first page for every active category; with one it
   * cursor-paginates a single category so sections can load more.
   */
  async categoryFeed(query: { category?: string; cursor?: string; take?: number } = {}) {
    const take = Math.min(Math.max(query.take ?? 12, 4), 40);
    const ORDER_BY = [{ status: 'asc' as const }, { currentParticipants: 'desc' as const }];

    if (query.category) {
      const cat = await this.prisma.category.findUnique({ where: { slug: query.category } });
      if (!cat) {
        throw new AppError({ status: HttpStatus.NOT_FOUND, code: ErrorCode.NOT_FOUND, detail: 'Category not found.' });
      }
      const rooms = await this.prisma.room.findMany({
        where: {
          type: 'public',
          status: { in: ['live', 'paused', 'ended'] },
          OR: [{ categoryId: cat.id }, { creator: { creatorProfile: { categories: { has: cat.slug } } } }],
        },
        orderBy: ORDER_BY,
        take: take + 1,
        skip: query.cursor ? 1 : 0,
        cursor: query.cursor ? { id: query.cursor } : undefined,
        include: ROOM_INCLUDE,
      });
      const hasMore = rooms.length > take;
      const items = rooms.slice(0, take).map((r) => this.serialize(r));
      return {
        groups: [
          {
            category: this.categoryMeta(cat),
            items,
            nextCursor: hasMore ? items[items.length - 1]!.id : null,
          },
        ],
      };
    }

    const categories = await this.prisma.category.findMany({
      where: { active: true },
      orderBy: { sortOrder: 'asc' },
    });
    const groups = await Promise.all(
      categories.map(async (cat) => {
        const rooms = await this.prisma.room.findMany({
          where: {
            type: 'public',
            status: { in: ['live', 'paused', 'ended'] },
            OR: [{ categoryId: cat.id }, { creator: { creatorProfile: { categories: { has: cat.slug } } } }],
          },
          orderBy: ORDER_BY,
          take,
          include: ROOM_INCLUDE,
        });
        const items = rooms.map((r) => this.serialize(r));
        return {
          category: this.categoryMeta(cat),
          items,
          nextCursor: rooms.length === take ? items[items.length - 1]!.id : null,
        };
      }),
    );
    return { groups: groups.filter((g) => g.items.length > 0) };
  }

  private categoryMeta(cat: {
    id: string;
    name: string;
    slug: string;
    icon: string | null;
    accentColor: string | null;
    sortOrder: number;
  }) {
    return {
      id: cat.id,
      name: cat.name,
      slug: cat.slug,
      icon: cat.icon,
      accentColor: cat.accentColor,
      sortOrder: cat.sortOrder,
    };
  }

  private async upcomingFor(profileTags: { categories?: { has: string }; subcategories?: { has: string } }) {
    const scheduled = await this.prisma.scheduledStream.findMany({
      where: { status: 'scheduled', scheduledAt: { gt: new Date() }, creator: { creatorProfile: { AND: [profileTags] } } },
      include: { creator: { select: { displayName: true, avatarUrl: true, creatorProfile: { select: { handle: true, displayName: true } } } } },
      orderBy: { scheduledAt: 'asc' },
      take: 10,
    });
    return scheduled.map((s) => ({
      id: s.id,
      title: s.title,
      description: s.description,
      scheduledAt: s.scheduledAt.toISOString(),
      creatorName: s.creator.creatorProfile?.displayName ?? s.creator.displayName,
      creatorHandle: s.creator.creatorProfile?.handle,
      avatarUrl: s.creator.avatarUrl,
    }));
  }

  // --- Phase 3: discovery ---

  async liveNow(viewerId?: string) {
    const rooms = await this.live();
    if (!viewerId) return { items: rooms };
    const blocked = await this.prisma.block.findMany({ where: { blockerId: viewerId }, select: { blockedId: true } });
    const hidden = new Set(blocked.map((b) => b.blockedId));
    return { items: rooms.filter((r) => !hidden.has(r.creatorId)) };
  }

  /** Heuristic trending: live viewers + last-hour joins and gifts. */
  async trending() {
    const hourAgo = new Date(Date.now() - 60 * 60 * 1000);
    const [rooms, joins, gifts] = await Promise.all([
      this.prisma.room.findMany({
        where: { status: 'live', type: 'public' },
        include: ROOM_INCLUDE,
      }),
      this.prisma.roomParticipant.groupBy({
        by: ['roomId'],
        where: { joinedAt: { gte: hourAgo }, leftAt: null },
        _count: { roomId: true },
      }),
      this.prisma.gift.groupBy({
        by: ['roomId'],
        where: { createdAt: { gte: hourAgo } },
        _count: { roomId: true },
        _sum: { amountTokens: true },
      }),
    ]);
    const joinMap = new Map(joins.map((j) => [j.roomId, j._count.roomId]));
    const giftMap = new Map(gifts.map((g) => [g.roomId, (g._count.roomId ?? 0) + Math.ceil((g._sum.amountTokens ?? 0) / 10)]));

    const ranked = rooms
      .map((r) => ({
        room: r,
        score: r.currentParticipants * 2 + (joinMap.get(r.id) ?? 0) + (giftMap.get(r.id) ?? 0),
      }))
      .sort((a, b) => b.score - a.score);

    return {
      items: ranked.map(({ room, score }) => ({ ...this.serialize(room), trendScore: score })),
    };
  }

  /** Cold-start friendly recommendations for the signed-in viewer. */
  async recommendations(viewerId?: string, excludeCreatorId?: string) {
    const liveRooms = await this.prisma.room.findMany({
      where: { status: 'live', type: 'public' },
      include: ROOM_INCLUDE,
      orderBy: { currentParticipants: 'desc' },
      take: 30,
    });

    const pool = excludeCreatorId ? liveRooms.filter((r) => r.creatorId !== excludeCreatorId) : liveRooms;

    if (viewerId) {
      const [follows, blocked] = await Promise.all([
        this.prisma.follow.findMany({ where: { followerId: viewerId }, select: { creatorId: true } }),
        this.prisma.block.findMany({ where: { blockerId: viewerId }, select: { blockedId: true } }),
      ]);
      const followedCreatorIds = follows.map((f) => f.creatorId);
      const hidden = new Set(blocked.map((b) => b.blockedId));
      const visible = pool.filter((r) => !hidden.has(r.creatorId));
      const fromFollows = visible.filter((r) => followedCreatorIds.includes(r.creatorId));
      const rest = visible.filter((r) => !followedCreatorIds.includes(r.creatorId));
      return { items: [...fromFollows, ...rest].slice(0, 20).map((r) => this.serialize(r)) };
    }

    return { items: pool.slice(0, 20).map((r) => this.serialize(r)) };
  }

  /**
   * Dynamic homepage feed. Sections are admin-configured (HomeSection rows,
   * ordered by sortOrder); `categorySlug` is the top tab the viewer picked —
   * constant sections (top_viewed / recently_opened / recommendations) get
   * filtered to that tab, scoped sections only render when they belong to it.
   * Sidebar filters (language / live / sort) apply to every section.
   */
  async homeSections(
    categorySlug?: string,
    viewerId?: string,
    opts: { language?: string; live?: boolean; sort?: string } = {},
  ) {
    const sections = await this.prisma.homeSection.findMany({
      where: { active: true },
      orderBy: { sortOrder: 'asc' },
      include: { category: true, subcategory: true },
    });

    let tabCategory: { id: string; slug: string } | null = null;
    if (categorySlug) {
      const cat = await this.prisma.category.findUnique({ where: { slug: categorySlug } });
      if (cat) tabCategory = { id: cat.id, slug: cat.slug };
    }

    const blocked = viewerId
      ? new Set(
          (await this.prisma.block.findMany({ where: { blockerId: viewerId }, select: { blockedId: true } })).map(
            (b) => b.blockedId,
          ),
        )
      : new Set<string>();

    const SCOPED = new Set(['category', 'subcategory', 'models']);
    type SerializedRoom = ReturnType<StreamsService['serialize']>;
    const out: Array<{ id: string; title: string; slug: string; type: string; items: SerializedRoom[] }> = [];

    for (const section of sections) {
      // A scoped section belongs to a specific tab — skip it under other tabs.
      if (SCOPED.has(section.type) && tabCategory && section.categoryId !== tabCategory.id) continue;

      const where: Prisma.RoomWhereInput = {
        type: 'public',
        status: opts.live ? 'live' : { in: ['live', 'paused'] },
      };

      if (opts.language) {
        where.creator = { creatorProfile: { languages: { has: opts.language } } };
      }

      if (section.type === 'category' && section.categoryId) {
        const cat = section.category;
        if (cat) {
          where.OR = [{ categoryId: section.categoryId }, { creator: { creatorProfile: { categories: { has: cat.slug } } } }];
        } else {
          where.categoryId = section.categoryId;
        }
      } else if (section.type === 'subcategory' && section.subcategoryId) {
        const sub = section.subcategory;
        if (sub) {
          where.OR = [
            { subcategoryId: section.subcategoryId },
            { creator: { creatorProfile: { subcategories: { has: sub.slug } } } },
          ];
        } else {
          where.subcategoryId = section.subcategoryId;
        }
      } else if (section.type === 'models' && section.creatorIds.length > 0) {
        where.creatorId = { in: section.creatorIds };
      } else if (tabCategory) {
        // Constant sections honour the selected tab.
        where.OR = [
          { categoryId: tabCategory.id },
          { creator: { creatorProfile: { categories: { has: tabCategory.slug } } } },
        ];
      }

      let items: SerializedRoom[];
      if (section.type === 'recommendations') {
        const rec = await this.recommendations(viewerId);
        items = rec.items;
        if (tabCategory) {
          items = items.filter((r) => r.categoryId === tabCategory!.id);
        }
      } else {
        // top_viewed / recently_opened have intrinsic ordering; other sections
        // honour the sidebar sort (default: viewers).
        const orderBy: Prisma.RoomOrderByWithRelationInput[] =
          section.type === 'top_viewed'
            ? [{ viewCount: 'desc' }]
            : section.type === 'recently_opened'
              ? [{ lastOpenedAt: 'desc' }]
              : opts.sort === 'newest'
                ? [{ startedAt: 'desc' }]
                : opts.sort === 'price_low'
                  ? [{ priceTokens: 'asc' }]
                  : opts.sort === 'price_high'
                    ? [{ priceTokens: 'desc' }]
                    : [{ currentParticipants: 'desc' }];
        const rooms = await this.prisma.room.findMany({
          where,
          orderBy,
          take: Math.min(Math.max(section.take, 1), 40),
          include: ROOM_INCLUDE,
        });
        items = rooms.map((r) => this.serialize(r));
      }

      items = items.filter((r) => !blocked.has(r.creatorId));
      if (items.length === 0) continue;
      out.push({ id: section.id, title: section.title, slug: section.slug, type: section.type, items });
    }

    return { sections: out };
  }

  async recommendedCreators(viewerId?: string) {
    const profiles = await this.prisma.creatorProfile.findMany({
      where: { verificationStatus: { in: ['verified', 'unverified'] } },
      include: {
        user: { select: { id: true, status: true, avatarUrl: true } },
      },
      take: 50,
    });

    let followedSet = new Set<string>();
    if (viewerId) {
      const follows = await this.prisma.follow.findMany({ where: { followerId: viewerId }, select: { creatorId: true } });
      followedSet = new Set(follows.map((f) => f.creatorId));
    }
    const blocked = viewerId
      ? new Set(
          (
            await this.prisma.block.findMany({ where: { blockerId: viewerId }, select: { blockedId: true } })
          ).map((b) => b.blockedId),
        )
      : new Set<string>();

    const withCounts = await Promise.all(
      profiles
        .filter((p) => p.user.status === 'active' && !blocked.has(p.userId))
        .map(async (p) => {
          const followerCount = await this.prisma.follow.count({ where: { creatorId: p.userId } });
          const isFollowing = followedSet.has(p.userId);
          return { p, followerCount, isFollowing };
        }),
    );

    const sorted = withCounts.sort((a, b) => {
      if (a.isFollowing !== b.isFollowing) return a.isFollowing ? -1 : 1;
      const va = (a.p.verificationStatus === 'verified' ? 1000 : 0) + a.followerCount;
      const vb = (b.p.verificationStatus === 'verified' ? 1000 : 0) + b.followerCount;
      return vb - va;
    });

    return {
      items: sorted.slice(0, 20).map(({ p, followerCount, isFollowing }) => ({
        userId: p.userId,
        displayName: p.displayName,
        handle: p.handle,
        bio: p.bio,
        avatarUrl: p.avatarUrl,
        bannerUrl: p.bannerUrl,
        categories: p.categories,
        subcategories: p.subcategories,
        languages: p.languages,
        country: p.country,
        ageGroup: p.ageGroup,
        ethnicity: p.ethnicity,
        bodyType: p.bodyType,
        hairColor: p.hairColor,
        privateShows: p.privateShows,
        popular: p.popular,
        verificationStatus: p.verificationStatus,
        presence: p.presence,
        followerCount,
        isFollowing,
      })),
    };
  }

  async categoryStreams(slug: string, sort?: string, viewerId?: string) {
    const category = await this.prisma.category.findUnique({ where: { slug } });
    if (!category) {
      throw new AppError({ status: HttpStatus.NOT_FOUND, code: ErrorCode.NOT_FOUND, detail: 'Category not found.' });
    }
    const orderBy =
      sort === 'newest'
        ? [{ startedAt: 'desc' as const }]
        : [{ currentParticipants: 'desc' as const }];
    const rooms = await this.prisma.room.findMany({
      where: { categoryId: category.id, status: { in: ['live', 'paused'] }, type: 'public' },
      orderBy,
      include: ROOM_INCLUDE,
      take: 40,
    });
    const scheduled = await this.prisma.scheduledStream.findMany({
      where: { status: 'scheduled', scheduledAt: { gt: new Date() }, creator: { creatorProfile: { categories: { has: slug } } } },
      include: { creator: { select: { displayName: true, avatarUrl: true, creatorProfile: { select: { handle: true, displayName: true } } } } },
      orderBy: { scheduledAt: 'asc' },
      take: 10,
    });

    const hidden = viewerId
      ? new Set(
          (
            await this.prisma.block.findMany({ where: { blockerId: viewerId }, select: { blockedId: true } })
          ).map((b) => b.blockedId),
        )
      : new Set<string>();

    return {
      category: { id: category.id, name: category.name, slug: category.slug, icon: category.icon, accentColor: category.accentColor },
      items: rooms.filter((r) => !hidden.has(r.creatorId)).map((r) => this.serialize(r)),
      upcoming: scheduled
        .filter((s) => !hidden.has(s.creatorId))
        .map((s) => ({
          id: s.id,
          title: s.title,
          description: s.description,
          scheduledAt: s.scheduledAt.toISOString(),
          creatorName: s.creator.creatorProfile?.displayName ?? s.creator.displayName,
          creatorHandle: s.creator.creatorProfile?.handle,
          avatarUrl: s.creator.avatarUrl,
        })),
    };
  }

  async searchFilters(categorySlug?: string) {
    const profileWhere: Prisma.CreatorProfileWhereInput = { presence: { in: ['live', 'private_group', 'one_to_one'] } };
    if (categorySlug) {
      profileWhere.AND = [{ categories: { has: categorySlug } }];
    }
    const [categories, subs, profiles] = await Promise.all([
      this.prisma.category.findMany({ where: { active: true }, orderBy: { sortOrder: 'asc' } }),
      this.prisma.subcategory.findMany({
        where: { active: true },
        orderBy: { sortOrder: 'asc' },
      }),
      this.prisma.creatorProfile.findMany({
        select: {
          languages: true,
          country: true,
          ageGroup: true,
          ethnicity: true,
          bodyType: true,
          hairColor: true,
          privateShows: true,
          popular: true,
        },
        where: profileWhere,
      }),
    ]);
    const languages = [...new Set(profiles.flatMap((p) => p.languages))].filter(Boolean).sort();

    const priceRange = await this.prisma.room.aggregate({
      where: { type: { in: ['paid_group'] }, status: { in: ['live', 'paused'] } },
      _min: { priceTokens: true },
      _max: { priceTokens: true },
    });

    const facet = (key: 'country' | 'ageGroup' | 'ethnicity' | 'bodyType' | 'hairColor') => {
      const counts = new Map<string, number>();
      for (const p of profiles) {
        const v = p[key];
        if (v) counts.set(v, (counts.get(v) ?? 0) + 1);
      }
      return [...counts.entries()]
        .map(([value, count]) => ({ value, label: value, count }))
        .sort((a, b) => b.count - a.count);
    };

    let privateShowsCount = 0;
    let popularCount = 0;
    for (const p of profiles) {
      if (p.privateShows) privateShowsCount += 1;
      if (p.popular) popularCount += 1;
    }

    return {
      categories: categories.map((c) => ({
        id: c.id,
        name: c.name,
        slug: c.slug,
        icon: c.icon,
        accentColor: c.accentColor,
        subcategories: subs
          .filter((s) => s.categoryId === c.id)
          .map((s) => ({ id: s.id, name: s.name, slug: s.slug })),
      })),
      languages,
      priceRange: { min: priceRange._min.priceTokens ?? 0, max: priceRange._max.priceTokens ?? 500 },
      sorts: [
        { value: 'trending', label: 'Trending' },
        { value: 'viewers', label: 'Most viewers' },
        { value: 'newest', label: 'Newest' },
        { value: 'price_low', label: 'Price: low to high' },
        { value: 'price_high', label: 'Price: high to low' },
      ],
      specials: {
        country: facet('country'),
        ageGroup: facet('ageGroup'),
        ethnicity: facet('ethnicity'),
        bodyType: facet('bodyType'),
        hairColor: facet('hairColor'),
        privateShows: { count: privateShowsCount },
        popular: { count: popularCount },
      },
    };
  }

  async search(q: string, type?: string) {
    const query = { contains: q, mode: 'insensitive' as const };
    const results: { type: string; id: string; title: string; subtitle?: string; imageUrl?: string | null }[] = [];

    if (!type || type === 'creators') {
      const creators = await this.prisma.creatorProfile.findMany({
        where: {
          OR: [{ displayName: query }, { handle: query }],
        },
        take: 10,
      });
      results.push(
        ...creators.map((c) => ({
          type: 'creator',
          id: c.userId,
          title: c.displayName,
          subtitle: c.handle,
          imageUrl: c.avatarUrl,
        })),
      );
    }

    if (!type || type === 'live') {
      const rooms = await this.prisma.room.findMany({
        where: { status: 'live', title: query },
        take: 10,
        include: { creator: { include: { creatorProfile: true } } },
      });
      results.push(
        ...rooms.map((r) => ({
          type: 'live',
          id: r.id,
          title: r.title,
          subtitle: r.creator.creatorProfile?.handle,
        })),
      );
    }

    if (!type || type === 'categories') {
      const categories = await this.prisma.category.findMany({
        where: { name: query, active: true },
        take: 10,
      });
      results.push(
        ...categories.map((c) => ({ type: 'category', id: c.id, title: c.name, subtitle: c.slug })),
      );
    }

    return results;
  }

  async create(userId: string, input: CreateStreamInput) {
    // One-click go-live: if a broadcast already exists, entering it again is a
    // no-op that returns the live room instead of failing.
    const existing = await this.prisma.room.findFirst({
      where: { creatorId: userId, type: 'public', status: { in: ['live', 'paused'] } },
    });
    if (existing) {
      return this.get(existing.id);
    }

    const creator = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        role: true,
        displayName: true,
        creatorProfile: { select: { displayName: true, languages: true } },
      },
    });
    if (creator?.role !== 'creator') {
      throw new AppError({
        status: HttpStatus.FORBIDDEN,
        code: ErrorCode.FORBIDDEN,
        detail: 'Only creators can start a stream.',
      });
    }

    const currentStatus = await this.presence.getStatus(userId);
    if (currentStatus !== 'offline') {
      // Self-heal: presence can outlive its engagement (crash between DB and
      // Redis, media-side abort, etc.). Only block go-live when the creator
      // genuinely still has an active private engagement; otherwise clear the
      // stale flag instead of dead-clicking the GO LIVE button.
      const [activeGroup, activeSession] = await Promise.all([
        this.prisma.room.findFirst({
          where: {
            creatorId: userId,
            type: { in: ['private_group', 'paid_group'] },
            status: { in: ['live', 'paused'] },
          },
          select: { id: true },
        }),
        this.prisma.privateSession.findFirst({
          where: { creatorId: userId, status: 'in_progress' },
          select: { id: true },
        }),
      ]);
      if (activeGroup || activeSession) {
        throw new AppError({
          status: HttpStatus.CONFLICT,
          code: ErrorCode.CONFLICT,
          detail: `Cannot start a stream while you are in another session (${currentStatus}).`,
        });
      }
      await this.presence.clearStale(userId);
    }

    // Going live requires no input: the room identity is derived from the
    // creator's profile, entry is free, and monetization happens in-live via
    // gifts, paid groups and 1:1 sessions.
    const profileName = creator.creatorProfile?.displayName || creator.displayName;
    const title = input.title?.trim() || (profileName ? `${profileName} is live` : 'Live now');
    const language = input.language ?? creator.creatorProfile?.languages?.[0];

    const room = await this.prisma.room.create({
      data: {
        creatorId: userId,
        title,
        description: input.description,
        categoryId: input.categoryId,
        language,
        type: 'public',
        priceTokens: 0,
        status: 'live',
        startedAt: new Date(),
      },
    });

    // Create the conversation for room chat.
    await this.prisma.conversation.create({
      data: { type: 'room', roomId: room.id },
    });

    // Spin up a mediasoup router for this room.
    try {
      await this.media.createRouter(room.id);
    } catch {
      await this.prisma.room.update({ where: { id: room.id }, data: { status: 'cancelled' } });
      throw new AppError({
        status: HttpStatus.BAD_GATEWAY,
        code: ErrorCode.INTERNAL,
        detail: 'Could not start media server for this stream.',
      });
    }

    await this.prisma.roomParticipant.upsert({
      where: { roomId_userId: { roomId: room.id, userId } },
      update: { role: 'creator', leftAt: null },
      create: { roomId: room.id, userId, role: 'creator' },
    });

    await this.presence.setStatus(userId, 'live', room.id);
    this.events.emit(InternalEvent.StreamStarted, { roomId: room.id });
    return this.get(room.id);
  }

  async createGroup(
    creatorId: string,
    parentRoomId: string,
    input: { priceTokens: number; schedule: boolean; leadMinutes?: number },
  ) {
    const parent = await this.prisma.room.findUnique({ where: { id: parentRoomId } });
    if (!parent) {
      throw new AppError({
        status: HttpStatus.NOT_FOUND,
        code: ErrorCode.ROOM_NOT_FOUND,
        detail: 'Parent room not found.',
      });
    }
    if (parent.creatorId !== creatorId) {
      throw new AppError({
        status: HttpStatus.FORBIDDEN,
        code: ErrorCode.ROOM_NOT_CREATOR,
        detail: 'Only the creator can start a private group.',
      });
    }
    if (parent.status !== 'live' && parent.status !== 'paused') {
      throw new AppError({
        status: HttpStatus.BAD_REQUEST,
        code: ErrorCode.ROOM_NOT_LIVE,
        detail: 'Your stream must be live to start a private group.',
      });
    }

    const currentStatus = await this.presence.getStatus(creatorId);
    if (currentStatus !== 'live') {
      throw new AppError({
        status: HttpStatus.CONFLICT,
        code: ErrorCode.CONFLICT,
        detail: `Cannot start a private group while you are in another session (${currentStatus}).`,
      });
    }

    const rates = await this.prisma.creatorRates.findUnique({ where: { creatorId } });
    const leadMinutes = Math.min(15, Math.max(1, input.leadMinutes ?? rates?.scheduleLeadMinutes ?? 5));
    const scheduledForAt = input.schedule ? new Date(Date.now() + leadMinutes * 60_000) : null;

    const room = await this.prisma.room.create({
      data: {
        creatorId,
        type: 'private_group',
        title: `${parent.title} — Private group`,
        parentRoomId,
        priceTokens: input.priceTokens,
        status: scheduledForAt ? 'scheduled' : 'live',
        scheduledForAt,
        startedAt: scheduledForAt ? null : new Date(),
      },
    });

    await this.prisma.conversation.create({ data: { type: 'room', roomId: room.id } });

    if (!scheduledForAt) {
      try {
        await this.media.createRouter(room.id);
      } catch {
        await this.prisma.room.update({ where: { id: room.id }, data: { status: 'cancelled' } });
        throw new AppError({
          status: HttpStatus.BAD_GATEWAY,
          code: ErrorCode.INTERNAL,
          detail: 'Could not start media server for this group.',
        });
      }
      // Enter group mode: pause the public stream and reflect the new mode.
      await this.liveMode.enterPrivate(creatorId, 'private_group', room.id);
    }

    this.events.emit(InternalEvent.PrivateGroupAnnounced, {
      groupId: room.id,
      roomId: parentRoomId,
      priceTokens: room.priceTokens,
      scheduledForAt: scheduledForAt?.toISOString() ?? null,
    });

    return this.get(room.id);
  }

  async listGroups(roomId: string) {
    const groups = await this.prisma.room.findMany({
      where: { parentRoomId: roomId, status: { in: ['scheduled', 'live', 'paused'] } },
      orderBy: { createdAt: 'asc' },
      include: ROOM_INCLUDE,
    });
    return groups.map((r) => this.serialize(r));
  }

  async cancelGroup(creatorId: string, groupId: string) {
    const room = await this.prisma.room.findUnique({ where: { id: groupId } });
    if (!room) {
      throw new AppError({
        status: HttpStatus.NOT_FOUND,
        code: ErrorCode.ROOM_NOT_FOUND,
        detail: 'Group not found.',
      });
    }
    if (room.creatorId !== creatorId) {
      throw new AppError({
        status: HttpStatus.FORBIDDEN,
        code: ErrorCode.ROOM_NOT_CREATOR,
        detail: 'Only the creator can cancel this group.',
      });
    }
    if (room.status !== 'scheduled') {
      throw new AppError({
        status: HttpStatus.CONFLICT,
        code: ErrorCode.CONFLICT,
        detail: 'Only scheduled groups can be cancelled.',
      });
    }
    await this.prisma.room.update({
      where: { id: groupId },
      data: { status: 'cancelled', endedAt: new Date() },
    });
    if (room.parentRoomId) {
      this.events.emit(InternalEvent.PrivateGroupCancelled, { groupId, roomId: room.parentRoomId });
    }
    return this.get(groupId);
  }

  private async activateDueGroups() {
    const due = await this.prisma.room.findMany({
      where: { status: 'scheduled', scheduledForAt: { lte: new Date() } },
      take: 50,
      select: { id: true },
    });
    for (const { id } of due) {
      // Cross-instance lock so multiple API replicas never double-activate.
      const locked = await this.redis.client.set(`lock:group-activate:${id}`, '1', 'EX', 60, 'NX');
      if (locked !== 'OK') continue;
      await this.activateGroup(id).catch(() => undefined);
    }
  }

  private async activateGroup(id: string) {
    const room = await this.prisma.room.findUnique({ where: { id } });
    if (!room || room.status !== 'scheduled') return;

    const parent = room.parentRoomId
      ? await this.prisma.room.findUnique({
          where: { id: room.parentRoomId },
          select: { status: true },
        })
      : null;
    // Parent gone or already ended → cancel the group instead of resurrecting it.
    if (room.parentRoomId && (!parent || !['live', 'paused'].includes(parent.status))) {
      await this.prisma.room.update({
        where: { id },
        data: { status: 'cancelled', endedAt: new Date() },
      });
      this.events.emit(InternalEvent.PrivateGroupCancelled, { groupId: id, roomId: room.parentRoomId });
      return;
    }

    try {
      await this.media.createRouter(id);
    } catch {
      await this.prisma.room.update({ where: { id }, data: { status: 'cancelled', endedAt: new Date() } });
      if (room.parentRoomId) {
        this.events.emit(InternalEvent.PrivateGroupCancelled, { groupId: id, roomId: room.parentRoomId });
      }
      return;
    }

    await this.prisma.room.update({
      where: { id },
      data: { status: 'live', startedAt: new Date() },
    });
    if (room.parentRoomId) {
      await this.liveMode.enterPrivate(room.creatorId, 'private_group', id);
      this.events.emit(InternalEvent.PrivateGroupStarted, { groupId: id, roomId: room.parentRoomId });
    }
  }

  /**
   * Self-healing sweep for crashed creators / lost transitions:
   * (a) public room `paused` while presence says `live` → resume it;
   * (b) active rooms whose creator went offline with nobody producing →
   *     end them and their child groups cleanly.
   * Guarded updates make every step idempotent; an NX lock keeps
   * multiple API replicas from sweeping simultaneously.
   */
  private async recoverRooms() {
    const locked = await this.redis.client.set('lock:reconcile', '1', 'EX', 25, 'NX');
    if (locked !== 'OK') return;
    try {
      await this.recoverPausedPublics();
      await this.recoverPrivateLeaks();
      await this.recoverOfflineCreators();
    } catch {
      // Reconciliation is best-effort; never break the scheduler loop.
    }
  }

  /**
   * Privacy guard: while the creator is inside a private engagement, their
   * PUBLIC room must never produce media. The normal path pauses producers
   * best-effort; if that call failed (or a transition was lost mid-flight)
   * this sweep re-pauses the room and its router until it holds.
   */
  private async recoverPrivateLeaks() {
    const leaking = await this.prisma.room.findMany({
      where: {
        type: 'public',
        status: { in: ['live', 'paused'] },
        creator: { creatorProfile: { presence: { in: ['private_group', 'one_to_one'] } } },
      },
      select: { id: true, status: true },
      take: 50,
    });
    for (const room of leaking) {
      await this.prisma.room.updateMany({
        where: { id: room.id, status: 'live' },
        data: { status: 'paused' },
      });
      await this.media.setPaused(room.id, true).catch(() => undefined);
    }
  }

  private async recoverPausedPublics() {
    const stale = await this.prisma.room.findMany({
      where: {
        type: 'public',
        status: 'paused',
        creator: { creatorProfile: { presence: 'live' } },
      },
      select: { id: true, creatorId: true },
      take: 50,
    });
    for (const room of stale) {
      const resumed = await this.prisma.room.updateMany({
        where: { id: room.id, status: 'paused' },
        data: { status: 'live' },
      });
      if (resumed.count === 0) continue;
      await this.media.setPaused(room.id, false).catch(() => undefined);
      // Presence re-fan-out flips viewers stuck on the "private mode" overlay.
      await this.presence.setStatus(room.creatorId, 'live', room.id);
    }
  }

  private async recoverOfflineCreators() {
    const roots = await this.prisma.room.findMany({
      where: {
        type: 'public',
        status: { in: ['live', 'paused'] },
        creator: { creatorProfile: { presence: 'offline' } },
      },
      select: { id: true, status: true },
      take: 50,
    });
    for (const room of roots) {
      if (room.status === 'live') {
        // Confirm the broadcast is really dead before tearing down —
        // a producer on the router means the creator is still streaming.
        const producers = await this.media
          .listProducers(room.id)
          .then((p) => p.length)
          .catch(() => -1);
        if (producers !== 0) continue;
        await this.endStaleRoot(room.id);
        continue;
      }

      // Paused root: crashed while entering a group. If a child group is
      // still producing leave it alone; otherwise the whole tree is dead.
      const liveChild = await this.prisma.room.findFirst({
        where: { parentRoomId: room.id, status: { in: ['live', 'paused'] } },
        select: { id: true },
      });
      if (!liveChild) {
        await this.endStaleRoot(room.id);
        continue;
      }
      const childProducers = await this.media
        .listProducers(liveChild.id)
        .then((p) => p.length)
        .catch(() => -1);
      if (childProducers === 0) await this.endStaleRoot(room.id);
    }
  }

  private async endStaleRoot(roomId: string) {
    const updated = await this.prisma.room.updateMany({
      where: { id: roomId, status: { in: ['live', 'paused'] } },
      data: { status: 'ended', endedAt: new Date(), currentParticipants: 0 },
    });
    if (updated.count === 0) return;
    await this.prisma.roomParticipant.updateMany({
      where: { roomId, leftAt: null },
      data: { leftAt: new Date() },
    });
    await this.media.closeRouter(roomId).catch(() => undefined);
    await this.redis.client.del(`room:${roomId}:viewers`);
    this.events.emit(InternalEvent.StreamEnded, { roomId });
    await this.endActiveChildGroups(roomId);
  }

  async get(id: string) {
    const room = await this.prisma.room.findUnique({ where: { id }, include: ROOM_INCLUDE });
    if (!room) {
      throw new AppError({
        status: HttpStatus.NOT_FOUND,
        code: ErrorCode.ROOM_NOT_FOUND,
        detail: 'Room not found.',
      });
    }
    return this.serialize(room);
  }

  async end(userId: string, id: string) {
    const room = await this.prisma.room.findUnique({ where: { id } });
    if (!room) {
      throw new AppError({
        status: HttpStatus.NOT_FOUND,
        code: ErrorCode.ROOM_NOT_FOUND,
        detail: 'Room not found.',
      });
    }
    if (room.creatorId !== userId) {
      throw new AppError({
        status: HttpStatus.FORBIDDEN,
        code: ErrorCode.ROOM_NOT_CREATOR,
        detail: 'Only the creator can end this stream.',
      });
    }

    const isGroup = room.type === 'private_group' && room.parentRoomId;
    const parentRoomId = room.parentRoomId;

    await this.prisma.room.update({
      where: { id },
      data: { status: 'ended', endedAt: new Date(), currentParticipants: 0 },
    });
    await this.prisma.roomParticipant.updateMany({
      where: { roomId: id, leftAt: null },
      data: { leftAt: new Date() },
    });
    await this.media.closeRouter(id).catch(() => undefined);
    await this.redis.client.del(`room:${id}:viewers`);
    this.events.emit(InternalEvent.StreamEnded, { roomId: id });

    if (isGroup && parentRoomId) {
      // Returning from a private group: resume the public stream.
      await this.liveMode.exitToPublic(userId, 'private_group');
    } else {
      // Ending the public stream (or a standalone paid room): tear down child
      // groups and drop back to the availability-driven base state.
      await this.endActiveChildGroups(id);
      await this.presence.revertToBase(userId);
    }

    return this.get(id);
  }

  private async endActiveChildGroups(parentRoomId: string) {
    const children = await this.prisma.room.findMany({
      where: { parentRoomId, status: { in: ['live', 'paused', 'scheduled'] } },
      select: { id: true, status: true },
    });
    for (const child of children) {
      await this.prisma.room.update({
        where: { id: child.id },
        data: {
          status: child.status === 'scheduled' ? 'cancelled' : 'ended',
          endedAt: new Date(),
          currentParticipants: 0,
        },
      });
      if (child.status !== 'scheduled') {
        await this.media.closeRouter(child.id).catch(() => undefined);
        await this.redis.client.del(`room:${child.id}:viewers`);
        this.events.emit(InternalEvent.StreamEnded, { roomId: child.id });
      }
      // Scheduled groups were announced to viewers — tell them it's off.
      this.events.emit(InternalEvent.PrivateGroupCancelled, { groupId: child.id, roomId: parentRoomId });
    }
  }

  async purchase(userId: string, id: string, idempotencyKey?: string) {
    const room = await this.prisma.room.findUnique({ where: { id } });
    if (!room) {
      throw new AppError({
        status: HttpStatus.NOT_FOUND,
        code: ErrorCode.ROOM_NOT_FOUND,
        detail: 'Room not found.',
      });
    }
    if (room.creatorId === userId) {
      return { ok: true, purchased: true, balance: await this.ledger.balance(userId) };
    }
    const isPaid = room.type === 'paid_group' || room.type === 'private_group';
    if (!isPaid || room.priceTokens <= 0) {
      throw new AppError({
        status: HttpStatus.BAD_REQUEST,
        code: ErrorCode.ROOM_NOT_PAID,
        detail: 'This room is not a paid room.',
      });
    }

    const key = idempotencyKey ?? `room_purchase:${id}:${userId}`;
    // Double-entry: viewer's entry fee debits while the host earns the same
    // tokens in one transaction.
    const result = await this.ledger.transfer(userId, room.creatorId, room.priceTokens, {
      reason: 'group_room',
      refType: 'room',
      refId: id,
      idempotencyKey: key,
    });

    if (room.type === 'private_group' && room.parentRoomId) {
      this.events.emit(InternalEvent.PrivateGroupJoined, {
        groupId: id,
        roomId: room.parentRoomId,
        viewerId: userId,
      });
    }

    return { ok: true, purchased: true, balance: result.debit.balanceAfter };
  }

  private async hasPurchased(userId: string, roomId: string): Promise<boolean> {
    const entry = await this.prisma.tokenLedger.findFirst({
      where: { userId, reason: 'group_room', refType: 'room', refId: roomId },
    });
    if (entry) return true;
    // Booked seats of scheduled calls grant the room they start.
    const booking = await this.prisma.callBooking.findFirst({
      where: { viewerId: userId, status: { in: ['booked', 'joined'] }, call: { roomId } },
    });
    return Boolean(booking);
  }

  async join(userId: string, id: string) {
    const room = await this.prisma.room.findUnique({ where: { id } });
    if (!room) {
      throw new AppError({
        status: HttpStatus.NOT_FOUND,
        code: ErrorCode.ROOM_NOT_FOUND,
        detail: 'Room not found.',
      });
    }
    if (room.status !== 'live') {
      throw new AppError({
        status: HttpStatus.BAD_REQUEST,
        code: ErrorCode.ROOM_NOT_LIVE,
        detail: 'This stream is not live.',
      });
    }
    if ((room.type === 'paid_group' || room.type === 'private_group') && room.creatorId !== userId) {
      const purchased = await this.hasPurchased(userId, id);
      if (!purchased) {
        throw new AppError({
          status: HttpStatus.PAYMENT_REQUIRED,
          code: ErrorCode.ROOM_NOT_PURCHASED,
          detail: 'Purchase required to join this room.',
        });
      }
    }
    if (room.participantLimit > 0 && room.currentParticipants >= room.participantLimit) {
      throw new AppError({
        status: HttpStatus.CONFLICT,
        code: ErrorCode.ROOM_FULL,
        detail: 'This room is full.',
      });
    }

    const existing = await this.prisma.roomParticipant.findUnique({
      where: { roomId_userId: { roomId: id, userId } },
      select: { leftAt: true },
    });
    const participant = await this.prisma.roomParticipant.upsert({
      where: { roomId_userId: { roomId: id, userId } },
      update: { leftAt: null, joinedAt: new Date() },
      create: { roomId: id, userId, role: 'viewer' },
    });
    // Each (re)join session counts as one view; lastOpenedAt always refreshes
    // so "Recently opened" reflects the latest visit.
    await this.prisma.room.update({
      where: { id },
      data: {
        ...( !existing || existing.leftAt !== null ? { viewCount: { increment: 1 } } : {}),
        lastOpenedAt: new Date(),
      },
    });
    // Viewer counts are owned exclusively by the gateway's socket recount;
    // no parallel Redis counter here.

    return participant;
  }

  async leave(userId: string, id: string) {
    await this.prisma.roomParticipant.updateMany({
      where: { roomId: id, userId, leftAt: null },
      data: { leftAt: new Date() },
    });
    return { ok: true };
  }

  async participants(id: string) {
    const parts = await this.prisma.roomParticipant.findMany({
      where: { roomId: id, leftAt: null },
      include: {
        user: { select: { id: true, email: true, role: true, status: true, avatarUrl: true, createdAt: true } },
      },
    });
    return parts.map((p) => ({
      roomId: p.roomId,
      role: p.role,
      muted: p.muted,
      joinedAt: p.joinedAt.toISOString(),
      user: { ...p.user, createdAt: p.user.createdAt.toISOString() },
    }));
  }

  async mediaCapabilities(id: string) {
    const room = await this.prisma.room.findUnique({ where: { id } });
    if (!room || room.status !== 'live') {
      throw new AppError({
        status: HttpStatus.NOT_FOUND,
        code: ErrorCode.ROOM_NOT_LIVE,
        detail: 'This stream is not live.',
      });
    }
    return this.media.createRouter(id);
  }

  private serialize(room: {
    id: string;
    creatorId: string;
    type: string;
    title: string;
    description: string | null;
    categoryId: string | null;
    subcategoryId?: string | null;
    language: string | null;
    status: string;
    priceTokens: number;
    participantLimit: number;
    currentParticipants: number;
    startedAt: Date | null;
    endedAt: Date | null;
    parentRoomId: string | null;
    scheduledForAt: Date | null;
    createdAt: Date;
    creator: {
      id: string;
      email: string | null;
      phone: string | null;
      role: UserRole;
      status: string;
      avatarUrl: string | null;
      displayName: string | null;
      createdAt: Date;
      creatorProfile?: { handle: string; displayName: string; presence: string } | null;
    };
    category?: { id: string; name: string; slug: string; icon: string | null; accentColor: string | null; sortOrder: number; active: boolean } | null;
    subcategory?: { id: string; name: string; slug: string; sortOrder: number; active: boolean } | null;
  }) {
    return {
      id: room.id,
      creatorId: room.creatorId,
      type: room.type,
      title: room.title,
      description: room.description,
      categoryId: room.categoryId,
      category: room.category,
      subcategoryId: room.subcategoryId ?? null,
      subcategory: room.subcategory ?? null,
      language: room.language,
      status: room.status,
      priceTokens: room.priceTokens,
      participantLimit: room.participantLimit,
      currentParticipants: room.currentParticipants,
      startedAt: room.startedAt?.toISOString() ?? null,
      endedAt: room.endedAt?.toISOString() ?? null,
      parentRoomId: room.parentRoomId,
      scheduledForAt: room.scheduledForAt?.toISOString() ?? null,
      createdAt: room.createdAt.toISOString(),
      creator: {
        id: room.creator.id,
        email: room.creator.email,
        phone: room.creator.phone,
        role: room.creator.role,
        status: room.creator.status,
        avatarUrl: room.creator.avatarUrl,
        handle: room.creator.creatorProfile?.handle,
        displayName: room.creator.creatorProfile?.displayName ?? room.creator.displayName,
        presence: room.creator.creatorProfile?.presence ?? 'offline',
        createdAt: room.creator.createdAt.toISOString(),
      },
    };
  }
}
