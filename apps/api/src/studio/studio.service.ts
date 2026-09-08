import { Injectable } from '@nestjs/common';
import { HttpStatus } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.module';
import { PresenceService } from '../presence/presence.module';
import { AppError } from '../common/app-error';
import { ErrorCode } from '../common/error-codes';

@Injectable()
export class StudioService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly presence: PresenceService,
  ) {}

  async overview(userId: string) {
    const [profile, liveRoom, followerCount] = await Promise.all([
      this.prisma.creatorProfile.findUnique({ where: { userId } }),
      this.prisma.room.findFirst({
        where: { creatorId: userId, type: 'public', status: { in: ['live', 'paused'] } },
      }),
      this.prisma.follow.count({ where: { creatorId: userId } }),
    ]);
    if (!profile) {
      throw new AppError({
        status: HttpStatus.FORBIDDEN,
        code: ErrorCode.FORBIDDEN,
        detail: 'Only creators can access the studio.',
      });
    }
    return {
      displayName: profile.displayName,
      handle: profile.handle,
      verificationStatus: profile.verificationStatus,
      presence: profile.presence,
      isAvailable: profile.isAvailable,
      followerCount,
      liveRoom: liveRoom
        ? { id: liveRoom.id, title: liveRoom.title, status: liveRoom.status, currentParticipants: liveRoom.currentParticipants }
        : null,
    };
  }

  /** Creator-controlled "Online" toggle — visible without broadcasting. */
  async setAvailability(userId: string, isAvailable: boolean) {
    await this.presence.setAvailability(userId, isAvailable);
    return { isAvailable };
  }

  async streams(userId: string) {
    return this.prisma.room.findMany({
      where: { creatorId: userId },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
  }

  async updateProfile(
    userId: string,
    input: {
      displayName?: string;
      bio?: string;
      categories?: string[];
      subcategories?: string[];
      languages?: string[];
      country?: string;
      ageGroup?: string;
      ethnicity?: string;
      bodyType?: string;
      hairColor?: string;
      privateShows?: boolean;
    },
  ) {
    const data: Record<string, unknown> = {};
    if (input.displayName) data.displayName = input.displayName;
    if (input.bio !== undefined) data.bio = input.bio;
    if (input.categories) data.categories = input.categories;
    if (input.subcategories) data.subcategories = input.subcategories;
    if (input.languages) data.languages = input.languages;
    if (input.country !== undefined) data.country = input.country || null;
    if (input.ageGroup !== undefined) data.ageGroup = input.ageGroup || null;
    if (input.ethnicity !== undefined) data.ethnicity = input.ethnicity || null;
    if (input.bodyType !== undefined) data.bodyType = input.bodyType || null;
    if (input.hairColor !== undefined) data.hairColor = input.hairColor || null;
    if (input.privateShows !== undefined) data.privateShows = input.privateShows;

    return this.prisma.creatorProfile.upsert({
      where: { userId },
      update: data,
      create: {
        userId,
        displayName: input.displayName ?? 'Creator',
        handle: await this.uniqueHandle(userId),
        ...data,
      },
    });
  }

  async applyVerification(userId: string, documentUrl?: string) {
    const profile = await this.prisma.creatorProfile.findUnique({ where: { userId } });
    if (!profile) {
      throw new AppError({ status: HttpStatus.FORBIDDEN, code: ErrorCode.FORBIDDEN, detail: 'Only creators can apply.' });
    }
    if (profile.verificationStatus === 'pending') {
      throw new AppError({
        status: HttpStatus.CONFLICT,
        code: ErrorCode.VALIDATION_FAILED,
        detail: 'Your verification request is already being reviewed.',
      });
    }
    if (!documentUrl && !profile.idDocumentUrl) {
      throw new AppError({
        status: HttpStatus.BAD_REQUEST,
        code: ErrorCode.VALIDATION_FAILED,
        detail: 'Upload a government ID document before requesting verification.',
      });
    }
    await this.prisma.creatorProfile.update({
      where: { userId },
      data: {
        verificationStatus: 'pending',
        ...(documentUrl ? { idDocumentUrl: documentUrl, idDocumentUploadedAt: new Date() } : {}),
      },
    });
    return { ok: true };
  }

  async creatorStatus(userId: string) {
    const profile = await this.prisma.creatorProfile.findUnique({ where: { userId } });
    if (!profile) {
      throw new AppError({ status: HttpStatus.FORBIDDEN, code: ErrorCode.FORBIDDEN, detail: 'Only creators can access the studio.' });
    }
    return {
      verificationStatus: profile.verificationStatus,
      handle: profile.handle,
      displayName: profile.displayName,
      bio: profile.bio,
      categories: profile.categories,
      subcategories: profile.subcategories,
      languages: profile.languages,
      country: profile.country,
      ageGroup: profile.ageGroup,
      ethnicity: profile.ethnicity,
      bodyType: profile.bodyType,
      hairColor: profile.hairColor,
      privateShows: profile.privateShows,
      popular: profile.popular,
    };
  }

  async moderationFilters(userId: string) {
    const profile = await this.prisma.creatorProfile.findUnique({ where: { userId }, select: { wordFilters: true } });
    return { wordFilters: profile?.wordFilters ?? [] };
  }

  async updateModerationFilters(userId: string, wordFilters: string[]) {
    await this.prisma.creatorProfile.update({
      where: { userId },
      data: { wordFilters: wordFilters.map((w) => w.trim().toLowerCase()).filter(Boolean).slice(0, 100) },
    });
    return { wordFilters };
  }

  private async uniqueHandle(userId: string): Promise<string> {
    const base = userId.slice(0, 8);
    const handle = `${base}`;
    const exists = await this.prisma.creatorProfile.findUnique({ where: { handle } });
    if (exists) return `${base}-${userId.slice(0, 4)}`;
    return handle;
  }

  async rates(userId: string) {
    const rates = await this.prisma.creatorRates.findUnique({ where: { creatorId: userId } });
    return rates ?? {
      creatorId: userId,
      voiceRatePerMinTokens: 0,
      videoRatePerMinTokens: 0,
      groupRoomPriceTokens: 0,
      giftsEnabled: true,
      scheduleLeadMinutes: 5,
    };
  }

  async updateRates(
    userId: string,
    input: {
      voiceRatePerMinTokens?: number;
      videoRatePerMinTokens?: number;
      groupRoomPriceTokens?: number;
      giftsEnabled?: boolean;
      scheduleLeadMinutes?: number;
    },
  ) {
    const rates = await this.prisma.creatorRates.upsert({
      where: { creatorId: userId },
      update: {
        ...(input.voiceRatePerMinTokens !== undefined ? { voiceRatePerMinTokens: input.voiceRatePerMinTokens } : {}),
        ...(input.videoRatePerMinTokens !== undefined ? { videoRatePerMinTokens: input.videoRatePerMinTokens } : {}),
        ...(input.groupRoomPriceTokens !== undefined ? { groupRoomPriceTokens: input.groupRoomPriceTokens } : {}),
        ...(input.giftsEnabled !== undefined ? { giftsEnabled: input.giftsEnabled } : {}),
        ...(input.scheduleLeadMinutes !== undefined ? { scheduleLeadMinutes: input.scheduleLeadMinutes } : {}),
      },
      create: {
        creatorId: userId,
        voiceRatePerMinTokens: input.voiceRatePerMinTokens ?? 0,
        videoRatePerMinTokens: input.videoRatePerMinTokens ?? 0,
        groupRoomPriceTokens: input.groupRoomPriceTokens ?? 0,
        giftsEnabled: input.giftsEnabled ?? true,
        scheduleLeadMinutes: input.scheduleLeadMinutes ?? 5,
      },
    });
    return rates;
  }

  async sessionRequests(userId: string) {
    const requests = await this.prisma.privateSession.findMany({
      where: { creatorId: userId, status: 'requested' },
      orderBy: { createdAt: 'desc' },
      include: {
        viewer: { select: { id: true, email: true, role: true, status: true, avatarUrl: true, createdAt: true } },
      },
    });
    return requests.map((s) => ({
      id: s.id,
      type: s.type,
      status: s.status,
      ratePerMinTokens: s.ratePerMinTokens,
      createdAt: s.createdAt.toISOString(),
      viewer: {
        id: s.viewer.id,
        email: s.viewer.email,
        role: s.viewer.role,
        status: s.viewer.status,
        avatarUrl: s.viewer.avatarUrl,
        createdAt: s.viewer.createdAt.toISOString(),
      },
    }));
  }

  async earnings(userId: string) {
    // Authoritative split straight off the earnings rollups — the ledger's
    // mirrored credit entries are the single source of truth for what a
    // creator earned, so no ad-hoc aggregates are needed.
    const rows = await this.prisma.earningsDaily.groupBy({
      by: ['reason'],
      where: { creatorId: userId },
      _sum: { tokens: true },
    });
    const byReason = new Map(rows.map((r) => [r.reason, r._sum.tokens ?? 0]));
    return {
      gifts: byReason.get('gift') ?? 0,
      sessions: byReason.get('private_session') ?? 0,
      memberships: byReason.get('membership') ?? 0,
      groupRooms: byReason.get('group_room') ?? 0,
      total: rows.reduce((sum, r) => sum + (r._sum.tokens ?? 0), 0),
    };
  }

  async plans(userId: string) {
    const plans = await this.prisma.membershipPlan.findMany({
      where: { creatorId: userId },
      orderBy: { createdAt: 'asc' },
    });
    return plans.map((p) => ({
      id: p.id,
      creatorId: p.creatorId,
      name: p.name,
      priceTokens: p.priceTokens,
      period: p.period,
      benefits: this.parseBenefits(p.benefitsJson),
      active: p.active,
    }));
  }

  async createPlan(userId: string, input: { name: string; priceTokens: number; period: 'monthly' | 'one_time'; benefits?: string[] }) {
    const plan = await this.prisma.membershipPlan.create({
      data: {
        creatorId: userId,
        name: input.name,
        priceTokens: input.priceTokens,
        period: input.period,
        benefitsJson: input.benefits ? JSON.stringify(input.benefits) : null,
      },
    });
    return {
      id: plan.id,
      creatorId: plan.creatorId,
      name: plan.name,
      priceTokens: plan.priceTokens,
      period: plan.period,
      benefits: this.parseBenefits(plan.benefitsJson),
      active: plan.active,
    };
  }

  async updatePlan(userId: string, planId: string, input: { name?: string; priceTokens?: number; period?: 'monthly' | 'one_time'; benefits?: string[]; active?: boolean }) {
    const plan = await this.prisma.membershipPlan.findFirst({ where: { id: planId, creatorId: userId } });
    if (!plan) {
      throw new AppError({
        status: HttpStatus.NOT_FOUND,
        code: ErrorCode.PLAN_NOT_FOUND,
        detail: 'Plan not found.',
      });
    }
    const updated = await this.prisma.membershipPlan.update({
      where: { id: planId },
      data: {
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.priceTokens !== undefined ? { priceTokens: input.priceTokens } : {}),
        ...(input.period !== undefined ? { period: input.period } : {}),
        ...(input.benefits !== undefined ? { benefitsJson: JSON.stringify(input.benefits) } : {}),
        ...(input.active !== undefined ? { active: input.active } : {}),
      },
    });
    return {
      id: updated.id,
      creatorId: updated.creatorId,
      name: updated.name,
      priceTokens: updated.priceTokens,
      period: updated.period,
      benefits: this.parseBenefits(updated.benefitsJson),
      active: updated.active,
    };
  }

  private parseBenefits(json: string | null): string[] {
    if (!json) return [];
    try {
      const parsed = JSON.parse(json) as unknown;
      return Array.isArray(parsed) ? (parsed as string[]) : [];
    } catch {
      return [];
    }
  }
}
