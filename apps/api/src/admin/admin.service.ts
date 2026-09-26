import { Injectable } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { HttpStatus } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type {
  AdminCategoryRow,
  AdminPayoutRow,
  AdminTransactionRow,
  AdminUserRow,
  AnalyticsSummary,
  AuditLogDto,
  FeatureFlagDto,
  PayoutStatus,
  UserRole,
  UserStatus,
} from '@friend-live/contracts';
import { PrismaService } from '../prisma/prisma.module';
import { RedisService } from '../redis/redis.module';
import { MediaService } from '../media/media.service';
import { LedgerService } from '../wallet/ledger.service';
import { NotificationsService } from '../notifications/notifications.service';
import { AuditService } from '../audit/audit.service';
import { AppError } from '../common/app-error';
import { ErrorCode } from '../common/error-codes';
import { InternalEvent } from '../common/events';

const BAN_KEY = (userId: string) => `ban:user:${userId}`;
const FLAG_KEY = (key: string) => `flag:${key}`;

@Injectable()
export class AdminService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
    private readonly media: MediaService,
    private readonly notifications: NotificationsService,
    private readonly audit: AuditService,
    private readonly events: EventEmitter2,
    private readonly ledger: LedgerService,
  ) {}

  // --- Users ---

  async users(params: { query?: string; role?: string; status?: string; cursor?: string }) {
    const where = {
      ...(params.role ? { role: params.role as UserRole } : {}),
      ...(params.status ? { status: params.status as UserStatus } : {}),
      ...(params.query
        ? {
            OR: [
              { email: { contains: params.query, mode: 'insensitive' as const } },
              { displayName: { contains: params.query, mode: 'insensitive' as const } },
            ],
          }
        : {}),
    };
    const items = await this.prisma.user.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      take: 20,
      skip: params.cursor ? 1 : 0,
      cursor: params.cursor ? { id: params.cursor } : undefined,
      select: {
        id: true,
        email: true,
        phone: true,
        role: true,
        status: true,
        displayName: true,
        avatarUrl: true,
        twoFactorEnabled: true,
        createdAt: true,
        lastLoginAt: true,
      },
    });
    return {
      items: items.map((u) => this.serializeUserRow(u)),
      nextCursor: items.length === 20 ? items[items.length - 1]!.id : null,
    };
  }

  async userDetail(id: string) {
    const user = await this.prisma.user.findUnique({
      where: { id },
      include: {
        creatorProfile: { select: { handle: true, verificationStatus: true, displayName: true } },
      },
    });
    if (!user) {
      throw new AppError({ status: HttpStatus.NOT_FOUND, code: ErrorCode.USER_NOT_FOUND, detail: 'User not found.' });
    }
    const [followerCount, balance, reportCount] = await Promise.all([
      this.prisma.follow.count({ where: { creatorId: id } }),
      this.prisma.tokenLedger.findFirst({ where: { userId: id }, orderBy: { createdAt: 'desc' }, select: { balanceAfter: true } }),
      this.prisma.report.count({ where: { targetType: 'user', targetId: id } }),
    ]);
    return {
      ...this.serializeUserRow(user),
      bio: user.bio,
      creatorHandle: user.creatorProfile?.handle ?? null,
      verificationStatus: user.creatorProfile?.verificationStatus ?? null,
      followerCount,
      tokenBalance: balance?.balanceAfter ?? 0,
      reportCount,
    };
  }

  async updateUser(actorId: string, id: string, input: { status?: UserStatus; role?: UserRole }, ip?: string) {
    const user = await this.prisma.user.findUnique({ where: { id } });
    if (!user) {
      throw new AppError({ status: HttpStatus.NOT_FOUND, code: ErrorCode.USER_NOT_FOUND, detail: 'User not found.' });
    }
    if (id === actorId && input.status && input.status !== 'active') {
      throw new AppError({ status: HttpStatus.BAD_REQUEST, code: ErrorCode.VALIDATION_FAILED, detail: 'You cannot restrict your own account.' });
    }
    const updated = await this.prisma.user.update({
      where: { id },
      data: { ...(input.status ? { status: input.status } : {}), ...(input.role ? { role: input.role } : {}) },
    });

    if (input.status === 'banned' || input.status === 'suspended') {
      await this.redis.client.set(BAN_KEY(id), input.status);
      await this.prisma.userSession.deleteMany({ where: { userId: id } });
    }
    if (input.status === 'active' || input.status === 'restricted') {
      await this.redis.client.del(BAN_KEY(id));
    }

    await this.audit.log({
      actorId,
      action: 'admin.update_user',
      entityType: 'user',
      entityId: id,
      meta: input,
      ip,
    });
    if (input.status && input.status !== user.status) {
      await this.notifications.notify(id, {
        type: 'action_required',
        title: `Your account is now ${input.status}`,
        body: 'Contact support if you believe this was a mistake.',
      });
    }
    return this.serializeUserRow(updated);
  }

  // --- Creator popular flag ---

  async setPopular(actorId: string, userId: string, popular: boolean, ip?: string) {
    const profile = await this.prisma.creatorProfile.findUnique({ where: { userId } });
    if (!profile) {
      throw new AppError({ status: HttpStatus.NOT_FOUND, code: ErrorCode.USER_NOT_FOUND, detail: 'Creator not found.' });
    }
    const updated = await this.prisma.creatorProfile.update({ where: { userId }, data: { popular } });
    await this.audit.log({
      actorId,
      action: popular ? 'admin.mark_popular' : 'admin.unmark_popular',
      entityType: 'creator',
      entityId: userId,
      meta: { popular },
      ip,
    });
    return { userId, popular: updated.popular };
  }

  // --- Verification queue ---

  async verificationQueue(status?: string) {
    const items = await this.prisma.creatorProfile.findMany({
      where: { verificationStatus: (status ?? 'pending') as 'unverified' | 'pending' | 'verified' | 'rejected' },
      include: {
        user: { select: { id: true, avatarUrl: true, createdAt: true, _count: false } },
      },
      orderBy: { updatedAt: 'asc' },
      take: 50,
    });
    return Promise.all(
      items.map(async (p) => ({
        userId: p.userId,
        handle: p.handle,
        displayName: p.displayName,
        avatarUrl: p.avatarUrl ?? p.user.avatarUrl,
        verificationStatus: p.verificationStatus,
        categories: p.categories,
        idDocumentUrl: p.idDocumentUrl,
        idDocumentUploadedAt: p.idDocumentUploadedAt?.toISOString() ?? null,
        followerCount: await this.prisma.follow.count({ where: { creatorId: p.userId } }),
        appliedAt: p.updatedAt.toISOString(),
      })),
    );
  }

  /** Full onboarding/verification detail for one applicant (admin "View"). */
  async verificationDetail(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        phone: true,
        role: true,
        status: true,
        emailVerified: true,
        createdAt: true,
        lastLoginAt: true,
      },
    });
    if (!user) {
      throw new AppError({ status: HttpStatus.NOT_FOUND, code: ErrorCode.USER_NOT_FOUND, detail: 'User not found.' });
    }
    const profile = await this.prisma.creatorProfile.findUnique({ where: { userId } });
    if (!profile) {
      throw new AppError({ status: HttpStatus.NOT_FOUND, code: ErrorCode.USER_NOT_FOUND, detail: 'Creator profile not found.' });
    }
    const rates = await this.prisma.creatorRates.findUnique({ where: { creatorId: userId } });
    const followerCount = await this.prisma.follow.count({ where: { creatorId: userId } });

    let socialLinks: Array<{ platform: string; url: string }> = [];
    try {
      const parsed = JSON.parse(profile.socialLinks as unknown as string) as unknown;
      if (Array.isArray(parsed)) socialLinks = parsed as Array<{ platform: string; url: string }>;
    } catch {
      socialLinks = [];
    }

    return {
      ...user,
      lastLoginAt: user.lastLoginAt?.toISOString() ?? null,
      createdAt: user.createdAt.toISOString(),
      profile: {
        handle: profile.handle,
        displayName: profile.displayName,
        bio: profile.bio,
        avatarUrl: profile.avatarUrl,
        bannerUrl: profile.bannerUrl,
        languages: profile.languages,
        birthDate: profile.birthDate?.toISOString() ?? null,
        age: profile.birthDate ? Math.floor((Date.now() - profile.birthDate.getTime()) / (365.25 * 24 * 3600 * 1000)) : null,
        interestedIn: profile.interestedIn,
        bodyType: profile.bodyType,
        ethnicity: profile.ethnicity,
        specifics: profile.specifics,
        hairColor: profile.hairColor,
        eyeColor: profile.eyeColor,
        subculture: profile.subculture,
        socialLinks,
        avatarUploadedAt: profile.avatarUrl ? profile.updatedAt.toISOString() : null,
        idDocumentUrl: profile.idDocumentUrl,
        idDocumentUploadedAt: profile.idDocumentUploadedAt?.toISOString() ?? null,
        selfieUrl: profile.selfieUrl,
        verificationStatus: profile.verificationStatus,
        onboardingCompleted: profile.onboardingCompleted,
      },
      rates: rates
        ? {
            privateRatePerMinTokens: rates.privateRatePerMinTokens,
            exclusivePrivateRatePerMinTokens: rates.exclusivePrivateRatePerMinTokens,
            spyingRatePerMinTokens: rates.spyingRatePerMinTokens,
            groupShowRatePerMinTokens: rates.groupShowRatePerMinTokens,
            ticketShowPriceTokens: rates.ticketShowPriceTokens,
          }
        : null,
      followerCount,
    };
  }

  async decideVerification(
    actorId: string,
    userId: string,
    decision: 'approve' | 'reject',
    note?: string,
    ip?: string,
  ) {
    const profile = await this.prisma.creatorProfile.findUnique({ where: { userId } });
    if (!profile) {
      throw new AppError({ status: HttpStatus.NOT_FOUND, code: ErrorCode.USER_NOT_FOUND, detail: 'Creator not found.' });
    }
    if (profile.verificationStatus !== 'pending') {
      throw new AppError({ status: HttpStatus.CONFLICT, code: ErrorCode.VERIFICATION_NOT_PENDING, detail: 'This request is not pending.' });
    }
    const status = decision === 'approve' ? 'verified' : 'rejected';
    await this.prisma.creatorProfile.update({ where: { userId }, data: { verificationStatus: status } });
    // Approving completes model onboarding; rejecting frees the account so it
    // can be revised and resubmitted — either way they can log in again.
    await this.prisma.user.update({
      where: { id: userId },
      data: { status: 'active' },
    });
    await this.audit.log({
      actorId,
      action: `admin.verification_${decision}`,
      entityType: 'creator_profile',
      entityId: userId,
      meta: { note },
      ip,
    });
    await this.notifications.notify(userId, {
      type: decision === 'approve' ? 'system' : 'action_required',
      title: decision === 'approve' ? 'You are verified 🎉' : 'Verification update',
      body: note ?? (decision === 'approve' ? 'Your creator account is now verified.' : 'Your verification request was not approved.'),
    });
    return { ok: true, verificationStatus: status };
  }

  // --- Live monitor / emergency stop ---

  async liveStreams() {
    const rooms = await this.prisma.room.findMany({
      where: { status: { in: ['live', 'paused'] } },
      orderBy: { currentParticipants: 'desc' },
      include: {
        creator: { select: { id: true, email: true, creatorProfile: { select: { handle: true, displayName: true } } } },
        category: { select: { name: true } },
      },
    });
    return rooms.map((r) => ({
      id: r.id,
      title: r.title,
      type: r.type,
      status: r.status,
      viewers: r.currentParticipants,
      priceTokens: r.priceTokens,
      startedAt: r.startedAt?.toISOString() ?? null,
      category: r.category?.name ?? null,
      creator: {
        id: r.creator.id,
        handle: r.creator.creatorProfile?.handle ?? null,
        displayName: r.creator.creatorProfile?.displayName ?? r.creator.email,
      },
    }));
  }

  async emergencyStop(actorId: string, roomId: string, reason?: string, ip?: string) {
    const room = await this.prisma.room.findUnique({ where: { id: roomId } });
    if (!room) {
      throw new AppError({ status: HttpStatus.NOT_FOUND, code: ErrorCode.ROOM_NOT_FOUND, detail: 'Room not found.' });
    }
    if (room.status === 'ended') {
      return { ok: true, alreadyEnded: true };
    }

    await this.prisma.room.update({
      where: { id: roomId },
      data: { status: 'ended', endedAt: new Date(), currentParticipants: 0 },
    });
    await this.prisma.roomParticipant.updateMany({
      where: { roomId, leftAt: null },
      data: { leftAt: new Date() },
    });
    await this.media.closeRouter(roomId).catch(() => undefined);
    await this.redis.client.del(`room:${roomId}:viewers`);

    this.events.emit(InternalEvent.StreamStopped, {
      roomId,
      reason: reason ?? 'This stream was stopped by our team.',
      creatorId: room.creatorId,
    });

    await this.notifications.notify(room.creatorId, {
      type: 'action_required',
      title: 'Your stream was stopped',
      body: reason ?? 'A moderator ended your live stream.',
      data: { roomId },
    });
    await this.audit.log({
      actorId,
      action: 'admin.emergency_stop',
      entityType: 'room',
      entityId: roomId,
      meta: { reason, title: room.title },
      ip,
    });
    return { ok: true };
  }

  // --- Analytics ---

  async analytics(): Promise<AnalyticsSummary> {
    const weekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
    const dayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);

    const [
      totalUsers,
      totalCreators,
      streamsToday,
      liveNow,
      openReports,
      openTickets,
      pendingVerifications,
      purchased,
      spent,
      revenue,
      signups7d,
      gifts7d,
      sessions7d,
      topGifts,
    ] = await Promise.all([
      this.prisma.user.count(),
      this.prisma.user.count({ where: { role: 'creator' } }),
      this.prisma.room.count({ where: { startedAt: { gte: dayAgo } } }),
      this.prisma.room.count({ where: { status: 'live', type: 'public' } }),
      this.prisma.report.count({ where: { status: 'open' } }),
      this.prisma.supportTicket.count({ where: { status: { in: ['open', 'in_progress'] } } }),
      this.prisma.creatorProfile.count({ where: { verificationStatus: 'pending' } }),
      this.prisma.tokenLedger.aggregate({
        where: { direction: 'credit', reason: 'purchase', createdAt: { gte: weekAgo } },
        _sum: { amountTokens: true },
      }),
      this.prisma.tokenLedger.aggregate({
        where: { direction: 'debit', createdAt: { gte: weekAgo } },
        _sum: { amountTokens: true },
      }),
      this.prisma.paymentOrder.aggregate({
        where: { status: 'paid', paidAt: { gte: weekAgo } },
        _sum: { amountInr: true },
      }),
      this.prisma.user.count({ where: { createdAt: { gte: weekAgo } } }),
      this.prisma.gift.aggregate({ where: { createdAt: { gte: weekAgo } }, _count: true, _sum: { amountTokens: true } }),
      this.prisma.privateSession.count({ where: { createdAt: { gte: weekAgo } } }),
      this.prisma.gift.groupBy({
        by: ['recipientId'],
        where: { createdAt: { gte: weekAgo } },
        _sum: { amountTokens: true },
        orderBy: { _sum: { amountTokens: 'desc' } },
        take: 5,
      }),
    ]);

    const dau = await this.redis.client.keys('presence:*');

    const topCreators = await Promise.all(
      topGifts.map(async (g) => {
        const profile = await this.prisma.creatorProfile.findUnique({
          where: { userId: g.recipientId },
          select: { handle: true, displayName: true },
        });
        return {
          creatorId: g.recipientId,
          handle: profile?.handle ?? 'unknown',
          displayName: profile?.displayName ?? 'Unknown',
          tokensReceived7d: g._sum.amountTokens ?? 0,
        };
      }),
    );

    return {
      totals: {
        users: totalUsers,
        creators: totalCreators,
        streamsToday,
        liveNow,
        openReports,
        openTickets,
        pendingVerifications,
      },
      tokens: {
        purchased7d: purchased._sum.amountTokens ?? 0,
        spent7d: spent._sum.amountTokens ?? 0,
        revenueInr7d: revenue._sum.amountInr ?? 0,
      },
      activity: {
        signups7d,
        dau: dau.length,
        gifts7d: gifts7d._count,
        sessions7d,
      },
      topCreators,
    };
  }

  // --- Finance ---

  async transactions(cursor?: string): Promise<{ items: AdminTransactionRow[]; nextCursor: string | null }> {
    const items = await this.prisma.tokenLedger.findMany({
      orderBy: { createdAt: 'desc' },
      take: 20,
      skip: cursor ? 1 : 0,
      cursor: cursor ? { id: cursor } : undefined,
      include: { user: { select: { displayName: true, email: true } } },
    });
    return {
      items: items.map((t) => ({
        id: t.id,
        userId: t.userId,
        userName: t.user.displayName ?? t.user.email,
        direction: t.direction as 'credit' | 'debit',
        amountTokens: t.amountTokens,
        reason: t.reason,
        refType: t.refType,
        balanceAfter: t.balanceAfter,
        createdAt: t.createdAt.toISOString(),
      })),
      nextCursor: items.length === 20 ? items[items.length - 1]!.id : null,
    };
  }

  async payouts(): Promise<AdminPayoutRow[]> {
    const items = await this.prisma.payout.findMany({
      orderBy: { createdAt: 'desc' },
      take: 100,
      include: { creator: { select: { displayName: true, creatorProfile: { select: { handle: true } } } } },
    });
    return items.map((p) => ({
      id: p.id,
      creatorId: p.creatorId,
      creatorName: p.creator.displayName,
      creatorHandle: p.creator.creatorProfile?.handle ?? null,
      amountInr: p.amountInr,
      tokens: p.tokens,
      status: p.status as PayoutStatus,
      method: p.method as AdminPayoutRow['method'],
      destination: p.destination,
      reference: p.reference,
      period: p.period,
      notes: p.notes,
      requestedAt: p.requestedAt?.toISOString() ?? null,
      createdAt: p.createdAt.toISOString(),
      updatedAt: p.updatedAt.toISOString(),
    }));
  }

  async createPayout(actorId: string, input: { creatorId: string; amountInr: number; tokens?: number; period: string; notes?: string }, ip?: string) {
    const payout = await this.prisma.payout.create({
      data: {
        creatorId: input.creatorId,
        amountInr: input.amountInr,
        tokens: input.tokens,
        period: input.period,
        notes: input.notes,
      },
    });
    await this.audit.log({ actorId, action: 'admin.create_payout', entityType: 'payout', entityId: payout.id, meta: input, ip });
    await this.notifications.notify(input.creatorId, {
      type: 'transaction',
      title: 'Payout scheduled',
      body: `₹${input.amountInr} for period ${input.period}.`,
    });
    return payout;
  }

  async updatePayout(
    actorId: string,
    id: string,
    input: { status: PayoutStatus; amountInr?: number; reference?: string; notes?: string },
    ip?: string,
  ) {
    const existing = await this.prisma.payout.findUnique({ where: { id } });
    if (!existing) {
      throw new AppError({ status: HttpStatus.NOT_FOUND, code: ErrorCode.PAYOUT_NOT_FOUND, detail: 'Payout not found.' });
    }
    const updated = await this.prisma.payout.update({
      where: { id },
      data: {
        status: input.status,
        // Creator-raised requests carry amountInr 0 until an admin prices the
        // actual transfer; admin-created rows already have a figure.
        ...(input.amountInr != null ? { amountInr: input.amountInr } : {}),
        reference: input.reference,
        notes: input.notes,
      },
    });
    await this.audit.log({ actorId, action: 'admin.update_payout', entityType: 'payout', entityId: id, meta: input, ip });

    const changed = input.status !== existing.status;
    const tokens = existing.tokens ?? 0;
    // A creator-raised request already moved its tokens into escrow when it was
    // created, so settling it must not debit again — only a failure returns
    // them. Rows created directly by an admin never went to escrow, so those
    // still debit on settlement.
    const escrowed = existing.requestedAt != null;

    if (changed && tokens > 0) {
      if (input.status === 'paid' && !escrowed) {
        // spend → earn → payout, every hop on the ledger.
        await this.settleEscrow(existing.creatorId, id, tokens, 'debit', `payout:${id}`);
      } else if (input.status === 'failed' && escrowed) {
        await this.settleEscrow(existing.creatorId, id, tokens, 'credit', `payout-refund:${id}`);
      }
    }

    if (changed) {
      await this.notifications.notify(existing.creatorId, {
        type: 'transaction',
        title: `Payout ${input.status}`,
        body: `₹${updated.amountInr} payout for ${existing.period} is now ${input.status}.${input.reference ? ` Ref: ${input.reference}` : ''}`,
      });
    }
    return updated;
  }

  /**
   * Moves escrowed payout tokens back onto or off of the creator's ledger.
   * Failures are audited rather than thrown: the payout row is already in its
   * new state, and a retry through the admin queue is the intended recovery.
   */
  private async settleEscrow(
    creatorId: string,
    payoutId: string,
    tokens: number,
    direction: 'debit' | 'credit',
    idempotencyKey: string,
  ) {
    const opts = {
      reason: 'payout' as const,
      refType: 'payout',
      refId: payoutId,
      idempotencyKey,
    };
    try {
      if (direction === 'debit') await this.ledger.debit(creatorId, tokens, opts);
      else await this.ledger.credit(creatorId, tokens, { ...opts, reason: 'refund' });
    } catch (e) {
      await this.audit.log({
        action: `admin.payout_${direction}_failed`,
        entityType: 'payout',
        entityId: payoutId,
        meta: { creatorId, tokens, error: (e as Error).message },
      });
    }
  }

  // --- Packages & categories ---

  // --- Platform tip/gift stickers (GiftCatalog) ---

  async gifts() {
    return this.prisma.giftCatalog.findMany({ orderBy: { sortOrder: 'asc' } });
  }

  async createGift(actorId: string, input: { name: string; iconUrl?: string; tokenPrice: number; active?: boolean; sortOrder?: number }, ip?: string) {
    const max = await this.prisma.giftCatalog.aggregate({ _max: { sortOrder: true } });
    const gift = await this.prisma.giftCatalog.create({
      data: {
        name: input.name,
        iconUrl: input.iconUrl ?? '🎁',
        tokenPrice: Math.round(input.tokenPrice),
        active: input.active ?? true,
        sortOrder: input.sortOrder ?? (max._max.sortOrder ?? 0) + 1,
      },
    });
    await this.audit.log({ actorId, action: 'admin.create_gift', entityType: 'gift_catalog', entityId: gift.id, meta: input, ip });
    return gift;
  }

  async updateGift(
    actorId: string,
    id: string,
    input: Partial<{ name: string; iconUrl: string; tokenPrice: number; active: boolean; sortOrder: number }>,
    ip?: string,
  ) {
    const gift = await this.prisma.giftCatalog.update({
      where: { id },
      data: {
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.iconUrl !== undefined ? { iconUrl: input.iconUrl } : {}),
        ...(input.tokenPrice !== undefined ? { tokenPrice: Math.round(input.tokenPrice) } : {}),
        ...(input.active !== undefined ? { active: input.active } : {}),
        ...(input.sortOrder !== undefined ? { sortOrder: input.sortOrder } : {}),
      },
    });
    await this.audit.log({ actorId, action: 'admin.update_gift', entityType: 'gift_catalog', entityId: id, meta: input, ip });
    return gift;
  }

  async deleteGift(actorId: string, id: string, ip?: string) {
    try {
      await this.prisma.giftCatalog.delete({ where: { id } });
    } catch (err) {
      // Referenced by historical tip rows — deactivate instead of hard delete.
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2003') {
        await this.prisma.giftCatalog.update({ where: { id }, data: { active: false } });
      } else {
        throw err;
      }
    }
    await this.audit.log({ actorId, action: 'admin.delete_gift', entityType: 'gift_catalog', entityId: id, ip });
    return { ok: true };
  }


  async packages() {
    return this.prisma.tokenPackage.findMany({ orderBy: { sortOrder: 'asc' } });
  }

  async createPackage(actorId: string, input: { name: string; tokens: number; bonusTokens?: number; priceInr: number; popular?: boolean; active?: boolean }, ip?: string) {
    const max = await this.prisma.tokenPackage.aggregate({ _max: { sortOrder: true } });
    const pkg = await this.prisma.tokenPackage.create({
      data: {
        name: input.name,
        tokens: input.tokens,
        bonusTokens: input.bonusTokens ?? 0,
        priceInr: input.priceInr,
        popular: input.popular ?? false,
        active: input.active ?? true,
        sortOrder: (max._max.sortOrder ?? 0) + 1,
      },
    });
    await this.audit.log({ actorId, action: 'admin.create_package', entityType: 'token_package', entityId: pkg.id, meta: input, ip });
    return pkg;
  }

  async updatePackage(actorId: string, id: string, input: Partial<{ name: string; tokens: number; bonusTokens: number; priceInr: number; popular: boolean; active: boolean; sortOrder: number }>, ip?: string) {
    const pkg = await this.prisma.tokenPackage.update({ where: { id }, data: input });
    await this.audit.log({ actorId, action: 'admin.update_package', entityType: 'token_package', entityId: id, meta: input, ip });
    return pkg;
  }

  async categories(): Promise<AdminCategoryRow[]> {
    const [items, subs] = await Promise.all([
      this.prisma.category.findMany({
        orderBy: { sortOrder: 'asc' },
        include: { _count: { select: { rooms: true } } },
      }),
      this.prisma.subcategory.findMany({ orderBy: { sortOrder: 'asc' } }),
    ]);
    return items.map((c) => ({
      id: c.id,
      name: c.name,
      slug: c.slug,
      icon: c.icon,
      accentColor: c.accentColor,
      sortOrder: c.sortOrder,
      active: c.active,
      roomCount: c._count.rooms,
      subcategories: subs
        .filter((s) => s.categoryId === c.id)
        .map((s) => ({ id: s.id, name: s.name, slug: s.slug, sortOrder: s.sortOrder, active: s.active })),
    }));
  }

  async createCategory(actorId: string, input: { name: string; slug?: string; icon?: string; accentColor?: string }, ip?: string) {
    const slug = input.slug ?? input.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
    const category = await this.prisma.category.create({
      data: {
        name: input.name,
        slug,
        icon: input.icon,
        accentColor: input.accentColor,
        sortOrder: (await this.prisma.category.aggregate({ _max: { sortOrder: true } }))._max.sortOrder ?? 0 + 1,
      },
    });
    await this.audit.log({ actorId, action: 'admin.create_category', entityType: 'category', entityId: category.id, meta: input, ip });
    return category;
  }

  async updateCategory(actorId: string, id: string, input: Partial<{ name: string; icon: string; accentColor: string; sortOrder: number; active: boolean }>, ip?: string) {
    const category = await this.prisma.category.update({ where: { id }, data: input });
    await this.audit.log({ actorId, action: 'admin.update_category', entityType: 'category', entityId: id, meta: input, ip });
    return category;
  }

  async createSubcategory(actorId: string, categoryId: string, input: { name: string; slug?: string }, ip?: string) {
    if (!(await this.prisma.category.findUnique({ where: { id: categoryId } }))) {
      throw new AppError({ status: HttpStatus.NOT_FOUND, code: ErrorCode.NOT_FOUND, detail: 'Category not found.' });
    }
    let slug = input.slug ?? input.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
    // Slug is globally unique — disambiguate collisions with the parent prefix.
    if (await this.prisma.subcategory.findUnique({ where: { slug } })) {
      const parent = await this.prisma.category.findUnique({ where: { id: categoryId }, select: { slug: true } });
      slug = `${parent?.slug ?? categoryId}-${slug}`;
    }
    const sub = await this.prisma.subcategory.create({
      data: {
        name: input.name,
        slug,
        categoryId,
        sortOrder:
          (
            (await this.prisma.subcategory.aggregate({ where: { categoryId }, _max: { sortOrder: true } }))
              ._max.sortOrder ?? 0
          ) + 1,
      },
    });
    await this.audit.log({ actorId, action: 'admin.create_subcategory', entityType: 'subcategory', entityId: sub.id, meta: { ...input, categoryId }, ip });
    return sub;
  }

  async updateSubcategory(actorId: string, id: string, input: Partial<{ name: string; active: boolean; sortOrder: number }>, ip?: string) {
    const sub = await this.prisma.subcategory.update({ where: { id }, data: input });
    await this.audit.log({ actorId, action: 'admin.update_subcategory', entityType: 'subcategory', entityId: id, meta: input, ip });
    return sub;
  }

  async deleteSubcategory(actorId: string, id: string, ip?: string) {
    const sub = await this.prisma.subcategory.delete({ where: { id } });
    await this.prisma.room.updateMany({ where: { subcategoryId: id }, data: { subcategoryId: null } });
    await this.audit.log({ actorId, action: 'admin.delete_subcategory', entityType: 'subcategory', entityId: id, meta: { slug: sub.slug }, ip });
    return { ok: true };
  }

  // --- Home sections (dynamic homepage layout) ---

  async homeSections() {
    const sections = await this.prisma.homeSection.findMany({
      orderBy: { sortOrder: 'asc' },
      include: {
        category: { select: { name: true, slug: true } },
        subcategory: { select: { name: true, slug: true } },
      },
    });
    const creatorIds = [...new Set(sections.flatMap((s) => s.creatorIds))];
    const creators = creatorIds.length
      ? await this.prisma.user.findMany({
          where: { id: { in: creatorIds } },
          select: { id: true, displayName: true, avatarUrl: true, creatorProfile: { select: { handle: true, displayName: true } } },
        })
      : [];
    const creatorMap = new Map(
      creators.map((c) => [c.id, { id: c.id, handle: c.creatorProfile?.handle ?? null, displayName: c.creatorProfile?.displayName ?? c.displayName, avatarUrl: c.avatarUrl }]),
    );
    return sections.map((s) => ({
      id: s.id,
      title: s.title,
      slug: s.slug,
      type: s.type,
      categoryId: s.categoryId,
      categoryName: s.category?.name ?? null,
      subcategoryId: s.subcategoryId,
      subcategoryName: s.subcategory?.name ?? null,
      creatorIds: s.creatorIds,
      creators: s.creatorIds.map((id) => creatorMap.get(id)).filter(Boolean),
      take: s.take,
      sortOrder: s.sortOrder,
      active: s.active,
    }));
  }

  async createHomeSection(actorId: string, input: { title: string; slug?: string; type: string; categoryId?: string; subcategoryId?: string; creatorIds?: string[]; take?: number; sortOrder?: number; active?: boolean }, ip?: string) {
    await this.validateSectionRefs(input);
    const slug = input.slug ?? input.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
    if (await this.prisma.homeSection.findUnique({ where: { slug } })) {
      throw new AppError({ status: HttpStatus.CONFLICT, code: ErrorCode.CONFLICT, detail: 'A section with this slug already exists.' });
    }
    const max = (await this.prisma.homeSection.aggregate({ _max: { sortOrder: true } }))._max.sortOrder ?? 0;
    const section = await this.prisma.homeSection.create({
      data: {
        title: input.title,
        slug,
        type: input.type as never,
        categoryId: input.categoryId,
        subcategoryId: input.subcategoryId,
        creatorIds: input.creatorIds ?? [],
        take: input.take ?? 12,
        sortOrder: input.sortOrder ?? max + 1,
        active: input.active ?? true,
      },
    });
    await this.audit.log({ actorId, action: 'admin.create_home_section', entityType: 'home_section', entityId: section.id, meta: input, ip });
    return section;
  }

  async updateHomeSection(actorId: string, id: string, input: Partial<{ title: string; type: string; categoryId?: string | null; subcategoryId?: string | null; creatorIds: string[]; take: number; sortOrder: number; active: boolean }>, ip?: string) {
    const existing = await this.prisma.homeSection.findUnique({ where: { id } });
    if (!existing) {
      throw new AppError({ status: HttpStatus.NOT_FOUND, code: ErrorCode.NOT_FOUND, detail: 'Section not found.' });
    }
    await this.validateSectionRefs({ type: input.type ?? existing.type, categoryId: input.categoryId ?? existing.categoryId, subcategoryId: input.subcategoryId ?? existing.subcategoryId });
    const data: Record<string, unknown> = { ...input };
    if (input.title) {
      // Slug follows the title only when it was auto-derived.
      if (existing.slug === existing.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '')) {
        data.slug = input.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
      }
    }
    const section = await this.prisma.homeSection.update({ where: { id }, data });
    await this.audit.log({ actorId, action: 'admin.update_home_section', entityType: 'home_section', entityId: id, meta: input, ip });
    return section;
  }

  async deleteHomeSection(actorId: string, id: string, ip?: string) {
    const section = await this.prisma.homeSection.delete({ where: { id } });
    await this.audit.log({ actorId, action: 'admin.delete_home_section', entityType: 'home_section', entityId: id, meta: { slug: section.slug }, ip });
    return { ok: true };
  }

  async reorderHomeSections(actorId: string, orderedIds: string[], ip?: string) {
    await this.prisma.$transaction(
      orderedIds.map((id, index) => this.prisma.homeSection.update({ where: { id }, data: { sortOrder: index + 1 } })),
    );
    await this.audit.log({ actorId, action: 'admin.reorder_home_sections', entityType: 'home_section', entityId: orderedIds.join(','), meta: { orderedIds }, ip });
    return { ok: true };
  }

  private async validateSectionRefs(input: { type: string; categoryId?: string | null; subcategoryId?: string | null }) {
    if (input.type === 'category' && !input.categoryId) {
      throw new AppError({ status: HttpStatus.BAD_REQUEST, code: ErrorCode.VALIDATION_FAILED, detail: 'Category sections require a category.' });
    }
    if (input.type === 'subcategory' && !input.subcategoryId) {
      throw new AppError({ status: HttpStatus.BAD_REQUEST, code: ErrorCode.VALIDATION_FAILED, detail: 'Subcategory sections require a subcategory.' });
    }
    if (input.categoryId && !(await this.prisma.category.findUnique({ where: { id: input.categoryId } }))) {
      throw new AppError({ status: HttpStatus.NOT_FOUND, code: ErrorCode.NOT_FOUND, detail: 'Category not found.' });
    }
    if (input.subcategoryId && !(await this.prisma.subcategory.findUnique({ where: { id: input.subcategoryId } }))) {
      throw new AppError({ status: HttpStatus.NOT_FOUND, code: ErrorCode.NOT_FOUND, detail: 'Subcategory not found.' });
    }
  }

  // --- Feature flags ---

  async flags(): Promise<FeatureFlagDto[]> {
    const items = await this.prisma.featureFlag.findMany({ orderBy: { key: 'asc' } });
    return items.map((f) => ({
      id: f.id,
      key: f.key,
      enabled: f.enabled,
      description: f.description,
      roles: f.roles,
      updatedAt: f.updatedAt.toISOString(),
    }));
  }

  async updateFlag(actorId: string, key: string, input: { enabled?: boolean; roles?: string[]; description?: string }, ip?: string) {
    const flag = await this.prisma.featureFlag.upsert({
      where: { key },
      update: {
        ...(input.enabled !== undefined ? { enabled: input.enabled } : {}),
        ...(input.roles ? { roles: input.roles } : {}),
        ...(input.description !== undefined ? { description: input.description } : {}),
      },
      create: {
        key,
        enabled: input.enabled ?? false,
        roles: input.roles ?? [],
        description: input.description,
      },
    });
    // Invalidate the fast-path cache.
    await this.redis.client.del(FLAG_KEY(key));
    await this.audit.log({ actorId, action: 'admin.update_flag', entityType: 'feature_flag', entityId: key, meta: input, ip });
    return flag;
  }

  /** Fast feature-flag check with Redis cache (falls back to DB). */
  async isFlagEnabled(key: string): Promise<boolean> {
    const cached = await this.redis.client.get(FLAG_KEY(key));
    if (cached !== null) return cached === '1';
    const flag = await this.prisma.featureFlag.findUnique({ where: { key }, select: { enabled: true } });
    const enabled = flag?.enabled ?? false;
    await this.redis.client.set(FLAG_KEY(key), enabled ? '1' : '0', 'EX', 300);
    return enabled;
  }

  // --- Audit logs ---

  async auditLogs(params: { actorId?: string; entityType?: string; cursor?: string }): Promise<{ items: AuditLogDto[]; nextCursor: string | null }> {
    const items = await this.prisma.auditLog.findMany({
      where: {
        ...(params.actorId ? { actorId: params.actorId } : {}),
        ...(params.entityType ? { entityType: params.entityType } : {}),
      },
      orderBy: { createdAt: 'desc' },
      take: 30,
      skip: params.cursor ? 1 : 0,
      cursor: params.cursor ? { id: params.cursor } : undefined,
      include: { actor: { select: { displayName: true, email: true } } },
    });
    return {
      items: items.map((a) => ({
        id: a.id,
        actorId: a.actorId,
        actorName: a.actor?.displayName ?? a.actor?.email ?? null,
        action: a.action,
        entityType: a.entityType,
        entityId: a.entityId,
        metaJson: a.metaJson,
        ipHash: a.ipHash,
        createdAt: a.createdAt.toISOString(),
      })),
      nextCursor: items.length === 30 ? items[items.length - 1]!.id : null,
    };
  }

  private serializeUserRow(u: {
    id: string;
    email: string | null;
    phone: string | null;
    role: UserRole;
    status: UserStatus;
    displayName: string | null;
    avatarUrl: string | null;
    twoFactorEnabled: boolean;
    createdAt: Date;
    lastLoginAt: Date | null;
  }): AdminUserRow {
    return {
      id: u.id,
      email: u.email,
      phone: u.phone,
      role: u.role,
      status: u.status,
      displayName: u.displayName,
      avatarUrl: u.avatarUrl,
      twoFactorEnabled: u.twoFactorEnabled,
      createdAt: u.createdAt.toISOString(),
      lastLoginAt: u.lastLoginAt?.toISOString() ?? null,
    };
  }
}
