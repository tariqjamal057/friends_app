import { Injectable } from '@nestjs/common';
import { HttpStatus } from '@nestjs/common';
import type { CreatorEarnings } from '@friend-live/contracts';
import type { ChatAudienceMode } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.module';
import { PresenceService } from '../presence/presence.module';
import { readCreatorGoal, CREATOR_EARNINGS_REASONS } from '../creator-goal/read-goal';
import { AppError } from '../common/app-error';
import { ErrorCode } from '../common/error-codes';

export interface TipAmountOption {
  amountTokens: number;
  label?: string;
  iconUrl?: string | null;
}

export function parseIdList(json: unknown): string[] {
  if (typeof json !== 'string') return [];
  try {
    const parsed = JSON.parse(json) as unknown;
    return Array.isArray(parsed) ? (parsed as string[]).filter((id) => typeof id === 'string') : [];
  } catch {
    return [];
  }
}

export function parseTipAmounts(json: unknown): TipAmountOption[] {  if (typeof json !== 'string') return [];
  try {
    const parsed = JSON.parse(json) as unknown;
    if (!Array.isArray(parsed)) return [];
    return (parsed as TipAmountOption[]).filter(
      (t) => t && typeof t.amountTokens === 'number' && t.amountTokens > 0,
    );
  } catch {
    return [];
  }
}

@Injectable()
export class StudioService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly presence: PresenceService,
  ) {}

  async overview(userId: string) {
    // "Since midnight" — the studio deck and the Creator view tab both read
    // these to steer by, so they resolve once per request rather than being
    // polled per widget. Earnings come off the daily rollup, which is the
    // same source `earnings()` trusts.
    const now = new Date();
    const dayStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
    const [profile, liveRoom, followerCount, todayRollup, newFollowersToday, pendingChatRequests, pendingSessionRequests] =
      await Promise.all([
        this.prisma.creatorProfile.findUnique({ where: { userId } }),
        this.prisma.room.findFirst({
          where: { creatorId: userId, type: 'public', status: { in: ['live', 'paused'] } },
        }),
        this.prisma.follow.count({ where: { creatorId: userId } }),
        this.prisma.earningsDaily.aggregate({
          where: { creatorId: userId, day: { gte: dayStart }, reason: { in: CREATOR_EARNINGS_REASONS } },
          _sum: { tokens: true },
        }),
        this.prisma.follow.count({ where: { creatorId: userId, createdAt: { gte: dayStart } } }),
        this.prisma.chatRequest.count({ where: { creatorId: userId, status: 'pending' } }),
        this.prisma.privateSession.count({ where: { creatorId: userId, status: 'requested' } }),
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
      tokensToday: todayRollup._sum.tokens ?? 0,
      newFollowersToday,
      pendingRequests: pendingChatRequests + pendingSessionRequests,
      liveRoom: liveRoom
        ? {
            id: liveRoom.id,
            title: liveRoom.title,
            status: liveRoom.status,
            startedAt: liveRoom.startedAt,
            currentParticipants: liveRoom.currentParticipants,
          }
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
      eyeColor?: string;
      subculture?: string;
      birthDate?: string;
      interestedIn?: string[];
      specifics?: string[];
      socialLinks?: Array<{ platform: string; url: string }>;
      avatarUrl?: string;
      bannerUrl?: string;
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
    if (input.eyeColor !== undefined) data.eyeColor = input.eyeColor || null;
    if (input.subculture !== undefined) data.subculture = input.subculture || null;
    if (input.birthDate !== undefined) {
      data.birthDate = input.birthDate ? new Date(input.birthDate) : null;
    }
    if (input.interestedIn) data.interestedIn = input.interestedIn;
    if (input.specifics) data.specifics = input.specifics;
    if (input.socialLinks !== undefined) data.socialLinks = JSON.stringify(input.socialLinks);
    if (input.avatarUrl) data.avatarUrl = input.avatarUrl;
    if (input.bannerUrl) data.bannerUrl = input.bannerUrl;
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

  async submitOnboarding(userId: string, input: { documentUrl?: string; selfieUrl?: string }) {
    const profile = await this.prisma.creatorProfile.findUnique({ where: { userId } });
    if (!profile) {
      throw new AppError({ status: HttpStatus.FORBIDDEN, code: ErrorCode.FORBIDDEN, detail: 'Only creators can apply.' });
    }
    if (profile.verificationStatus === 'pending') {
      throw new AppError({
        status: HttpStatus.CONFLICT,
        code: ErrorCode.VALIDATION_FAILED,
        detail: 'Your application is already being reviewed.',
      });
    }
    if (!profile.birthDate) {
      throw new AppError({
        status: HttpStatus.BAD_REQUEST,
        code: ErrorCode.VALIDATION_FAILED,
        detail: 'Complete the profile details step before submitting.',
      });
    }
    const documentUrl = input.documentUrl ?? profile.idDocumentUrl;
    const selfieUrl = input.selfieUrl ?? profile.selfieUrl;
    if (!documentUrl || !selfieUrl) {
      throw new AppError({
        status: HttpStatus.BAD_REQUEST,
        code: ErrorCode.VALIDATION_FAILED,
        detail: 'Upload a government ID and a selfie before submitting for approval.',
      });
    }

    const data: Record<string, unknown> = {
      verificationStatus: 'pending',
      onboardingCompleted: true,
      idDocumentUrl: documentUrl,
      idDocumentUploadedAt: new Date(),
      selfieUrl,
    };

    await this.prisma.$transaction([
      this.prisma.creatorProfile.update({ where: { userId }, data }),
      this.prisma.user.update({ where: { id: userId }, data: { status: 'pending_approval' } }),
    ]);
    return { ok: true, status: 'pending_approval' as const };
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
      avatarUrl: profile.avatarUrl,
      bannerUrl: profile.bannerUrl,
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

  async onboardingDraft(userId: string) {
    const [profile, rates] = await Promise.all([
      this.prisma.creatorProfile.findUnique({ where: { userId } }),
      this.prisma.creatorRates.findUnique({ where: { creatorId: userId } }),
    ]);
    if (!profile) {
      throw new AppError({ status: HttpStatus.FORBIDDEN, code: ErrorCode.FORBIDDEN, detail: 'Only creators can access the studio.' });
    }
    return {
      displayName: profile.displayName,
      bio: profile.bio,
      avatarUrl: profile.avatarUrl,
      bannerUrl: profile.bannerUrl,
      languages: profile.languages,
      birthDate: profile.birthDate?.toISOString() ?? null,
      interestedIn: profile.interestedIn,
      bodyType: profile.bodyType,
      ethnicity: profile.ethnicity,
      specifics: profile.specifics,
      hairColor: profile.hairColor,
      eyeColor: profile.eyeColor,
      subculture: profile.subculture,
      socialLinks: this.parseSocialLinks(profile.socialLinks),
      idDocumentUrl: profile.idDocumentUrl,
      selfieUrl: profile.selfieUrl,
      onboardingCompleted: profile.onboardingCompleted,
      verificationStatus: profile.verificationStatus,
      rates: rates
        ? {
            privateRatePerMinTokens: rates.privateRatePerMinTokens,
            exclusivePrivateRatePerMinTokens: rates.exclusivePrivateRatePerMinTokens,
            spyingRatePerMinTokens: rates.spyingRatePerMinTokens,
            groupShowRatePerMinTokens: rates.groupShowRatePerMinTokens,
            ticketShowPriceTokens: rates.ticketShowPriceTokens,
          }
        : {
            privateRatePerMinTokens: 0,
            exclusivePrivateRatePerMinTokens: 0,
            spyingRatePerMinTokens: 0,
            groupShowRatePerMinTokens: 0,
            ticketShowPriceTokens: 0,
          },
    };
  }

  private parseSocialLinks(json: unknown): Array<{ platform: string; url: string }> {
    if (typeof json !== 'string') return [];
    try {
      const parsed = JSON.parse(json) as unknown;
      return Array.isArray(parsed) ? (parsed as Array<{ platform: string; url: string }>) : [];
    } catch {
      return [];
    }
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

  /**
   * The creator's full rate card. The per-minute show rates
   * (private / exclusive / spying / group / ticket) are stored on the same
   * row and accepted by `updateRates`, so they are read back here too —
   * the studio's "Your Pricing" card needs all of them in one round trip.
   */
  async rates(userId: string) {
    const rates = await this.prisma.creatorRates.findUnique({ where: { creatorId: userId } });
    return rates
      ? { ...rates, customTipAmounts: parseTipAmounts(rates.customTipAmounts), enabledGiftIds: rates.enabledGiftIds ? parseIdList(rates.enabledGiftIds) : null }
      : {
          creatorId: userId,
          voiceRatePerMinTokens: 0,
          videoRatePerMinTokens: 0,
          privateRatePerMinTokens: 0,
          exclusivePrivateRatePerMinTokens: 0,
          spyingRatePerMinTokens: 0,
          groupShowRatePerMinTokens: 0,
          ticketShowPriceTokens: 0,
          groupRoomPriceTokens: 0,
          giftsEnabled: true,
          customTipAmounts: [],
          enabledGiftIds: [],
          scheduleLeadMinutes: 5,
        };
  }

  /**
   * "My Show Settings" — the block of profile fields the studio's settings
   * console owns (what you do in the show, the goal bar, recording, who may
   * chat). Kept out of `updateProfile` so the two write paths stay disjoint.
   */
  async showSettings(userId: string) {
    const profile = await this.prisma.creatorProfile.findUnique({ where: { userId } });
    if (!profile) {
      throw new AppError({
        status: HttpStatus.FORBIDDEN,
        code: ErrorCode.FORBIDDEN,
        detail: 'Only creators can access the studio.',
      });
    }
    // The same read the fan-facing profile uses, so the host's Goal card and
    // the bar viewers see can never disagree about what has been raised.
    const goal = await readCreatorGoal(this.prisma, profile);
    return {
      // The public / private activity lists are the same fields onboarding fills.
      publicActivities: profile.interestedIn,
      privateActivities: profile.specifics,
      privateShows: profile.privateShows,
      offlineStatus: profile.offlineStatus,
      coverImageUrl: profile.coverImageUrl,
      teaserVideoUrl: profile.teaserVideoUrl,
      personalOffersEnabled: profile.personalOffersEnabled,
      personalOfferDiscount: profile.personalOfferDiscount,
      personalOffersShown: profile.personalOffersShown,
      personalOffersActive: profile.personalOffersActive,
      todayTopic: profile.todayTopic,
      showGoalLabel: profile.showGoalLabel,
      showGoalTokens: profile.showGoalTokens,
      showGoalStartedAt: profile.showGoalStartedAt,
      showGoalRaised: goal?.raised ?? 0,
      xAutopost: profile.xAutopost,
      recordPublic: profile.recordPublic,
      recordPrivate: profile.recordPrivate,
      recordPricePerMinToken: profile.recordPricePerMinToken,
      whoCanChat: profile.whoCanChat,
      kingOfRoomTokens: profile.kingOfRoomTokens,
      interactiveToyProvider: profile.interactiveToyProvider,
    };
  }

  async updateShowSettings(
    userId: string,
    input: {
      publicActivities?: string[];
      privateActivities?: string[];
      privateShows?: boolean;
      offlineStatus?: string;
      coverImageUrl?: string;
      teaserVideoUrl?: string;
      personalOffersEnabled?: boolean;
      personalOfferDiscount?: number;
      todayTopic?: string;
      showGoalLabel?: string;
      showGoalTokens?: number;
      xAutopost?: boolean;
      recordPublic?: boolean;
      recordPrivate?: boolean;
      recordPricePerMinToken?: number;
      whoCanChat?: ChatAudienceMode;
      kingOfRoomTokens?: number;
      interactiveToyProvider?: string;
    },
  ) {
    // A goal's progress is measured from `showGoalStartedAt` forward, so the
    // stamp has to be set the moment a goal goes from "none" to "running".
    // Renaming or re-targeting an existing goal must NOT move it, or a wording
    // tweak would wipe out everything fans have already contributed.
    const goalStart = await this.goalStartStamp(userId, input.showGoalTokens);

    await this.prisma.creatorProfile.update({
      where: { userId },
      data: {
        ...(input.publicActivities !== undefined ? { interestedIn: input.publicActivities } : {}),
        ...(input.privateActivities !== undefined ? { specifics: input.privateActivities } : {}),
        ...(input.privateShows !== undefined ? { privateShows: input.privateShows } : {}),
        ...(input.offlineStatus !== undefined ? { offlineStatus: input.offlineStatus } : {}),
        ...(input.coverImageUrl !== undefined ? { coverImageUrl: input.coverImageUrl } : {}),
        ...(input.teaserVideoUrl !== undefined ? { teaserVideoUrl: input.teaserVideoUrl } : {}),
        ...(input.personalOffersEnabled !== undefined ? { personalOffersEnabled: input.personalOffersEnabled } : {}),
        ...(input.personalOfferDiscount !== undefined ? { personalOfferDiscount: input.personalOfferDiscount } : {}),
        ...(input.todayTopic !== undefined ? { todayTopic: input.todayTopic } : {}),
        ...(input.showGoalLabel !== undefined ? { showGoalLabel: input.showGoalLabel } : {}),
        ...(input.showGoalTokens !== undefined ? { showGoalTokens: input.showGoalTokens } : {}),
        ...(goalStart !== undefined ? { showGoalStartedAt: goalStart } : {}),
        ...(input.xAutopost !== undefined ? { xAutopost: input.xAutopost } : {}),
        ...(input.recordPublic !== undefined ? { recordPublic: input.recordPublic } : {}),
        ...(input.recordPrivate !== undefined ? { recordPrivate: input.recordPrivate } : {}),
        ...(input.recordPricePerMinToken !== undefined ? { recordPricePerMinToken: input.recordPricePerMinToken } : {}),
        ...(input.whoCanChat !== undefined ? { whoCanChat: input.whoCanChat } : {}),
        ...(input.kingOfRoomTokens !== undefined ? { kingOfRoomTokens: input.kingOfRoomTokens } : {}),
        ...(input.interactiveToyProvider !== undefined ? { interactiveToyProvider: input.interactiveToyProvider } : {}),
      },
    });
    // Show settings are read straight from this response by the studio, so
    // returning the fresh card saves the client a second round trip.
    return this.showSettings(userId);
  }

  /**
   * When to write `showGoalStartedAt`, or undefined to leave it alone.
   *
   * The stamp is only ever (re)written on the edge where a goal comes into
   * existence: a target going from 0 to positive. Keeping it pinned there is
   * what stops "edit the label, lose all progress" — a label-only save returns
   * undefined and the original start survives.
   */
  private async goalStartStamp(
    userId: string,
    nextTokens?: number,
  ): Promise<Date | null | undefined> {
    if (nextTokens === undefined) return undefined;
    if (nextTokens <= 0) {
      // Clearing the goal drops the stamp too, so a later goal genuinely
      // starts fresh instead of inheriting this one's run.
      return null;
    }
    const profile = await this.prisma.creatorProfile.findUnique({
      where: { userId },
      select: { showGoalTokens: true, showGoalStartedAt: true },
    });
    // No prior goal, or one that never got a stamp (rows written before the
    // column existed): start counting from now.
    if (!profile || profile.showGoalTokens <= 0 || !profile.showGoalStartedAt) {
      return new Date();
    }
    return undefined;
  }

  /**
   * Bump the "offers shown / activated" counters the Personal Offers card
   * reports. Called by the viewer side when an offer is surfaced and again
   * when it converts, so the creator sees a funnel rather than a guess.
   */
  async recordPersonalOffer(creatorId: string, activated: boolean) {
    await this.prisma.creatorProfile.update({
      where: { userId: creatorId },
      data: activated
        ? { personalOffersShown: { increment: 1 }, personalOffersActive: { increment: 1 } }
        : { personalOffersShown: { increment: 1 } },
    });
  }

  async updateRates(
    userId: string,
    input: {
      voiceRatePerMinTokens?: number;
      videoRatePerMinTokens?: number;
      privateRatePerMinTokens?: number;
      exclusivePrivateRatePerMinTokens?: number;
      spyingRatePerMinTokens?: number;
      groupShowRatePerMinTokens?: number;
      ticketShowPriceTokens?: number;
      groupRoomPriceTokens?: number;
      giftsEnabled?: boolean;
      customTipAmounts?: TipAmountOption[];
      /** Creator selection of admin-defined sticker ids; null = all. */
      enabledGiftIds?: string[] | null;
      scheduleLeadMinutes?: number;
    },
  ) {
    const customTipAmounts =
      input.customTipAmounts !== undefined
        ? {
            customTipAmounts: input.customTipAmounts.length
              ? JSON.stringify(input.customTipAmounts)
              : null,
          }
        : {};
    // null means "every platform sticker is offered", which is stored as a
    // NULL column rather than an empty list — the two are not the same.
    const enabledGiftIds =
      input.enabledGiftIds !== undefined
        ? {
            enabledGiftIds:
              input.enabledGiftIds && input.enabledGiftIds.length
                ? JSON.stringify(input.enabledGiftIds)
                : null,
          }
        : {};
    const rates = await this.prisma.creatorRates.upsert({
      where: { creatorId: userId },
      update: {
        ...(input.voiceRatePerMinTokens !== undefined ? { voiceRatePerMinTokens: input.voiceRatePerMinTokens } : {}),
        ...(input.videoRatePerMinTokens !== undefined ? { videoRatePerMinTokens: input.videoRatePerMinTokens } : {}),
        ...(input.privateRatePerMinTokens !== undefined ? { privateRatePerMinTokens: input.privateRatePerMinTokens } : {}),
        ...(input.exclusivePrivateRatePerMinTokens !== undefined ? { exclusivePrivateRatePerMinTokens: input.exclusivePrivateRatePerMinTokens } : {}),
        ...(input.spyingRatePerMinTokens !== undefined ? { spyingRatePerMinTokens: input.spyingRatePerMinTokens } : {}),
        ...(input.groupShowRatePerMinTokens !== undefined ? { groupShowRatePerMinTokens: input.groupShowRatePerMinTokens } : {}),
        ...(input.ticketShowPriceTokens !== undefined ? { ticketShowPriceTokens: input.ticketShowPriceTokens } : {}),
        ...(input.groupRoomPriceTokens !== undefined ? { groupRoomPriceTokens: input.groupRoomPriceTokens } : {}),
        ...(input.giftsEnabled !== undefined ? { giftsEnabled: input.giftsEnabled } : {}),
        ...customTipAmounts,
        ...enabledGiftIds,
        ...(input.scheduleLeadMinutes !== undefined ? { scheduleLeadMinutes: input.scheduleLeadMinutes } : {}),
      },
      create: {
        creatorId: userId,
        voiceRatePerMinTokens: input.voiceRatePerMinTokens ?? 0,
        videoRatePerMinTokens: input.videoRatePerMinTokens ?? 0,
        privateRatePerMinTokens: input.privateRatePerMinTokens ?? 0,
        exclusivePrivateRatePerMinTokens: input.exclusivePrivateRatePerMinTokens ?? 0,
        spyingRatePerMinTokens: input.spyingRatePerMinTokens ?? 0,
        groupShowRatePerMinTokens: input.groupShowRatePerMinTokens ?? 0,
        ticketShowPriceTokens: input.ticketShowPriceTokens ?? 0,
        groupRoomPriceTokens: input.groupRoomPriceTokens ?? 0,
        giftsEnabled: input.giftsEnabled ?? true,
        ...customTipAmounts,
        ...enabledGiftIds,
        scheduleLeadMinutes: input.scheduleLeadMinutes ?? 5,
      },
    });
    return { ...rates, customTipAmounts: parseTipAmounts(rates.customTipAmounts), enabledGiftIds: rates.enabledGiftIds ? parseIdList(rates.enabledGiftIds) : null };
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

  async earnings(userId: string): Promise<CreatorEarnings> {
    // Authoritative split straight off the earnings rollups — the ledger's
    // mirrored credit entries are the single source of truth for what a
    // creator earned, so no ad-hoc aggregates are needed. Same shape the
    // wallet's earnings panel reads from GET /wallet/earnings.
    const now = new Date();
    const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
    const [rows, monthRows] = await Promise.all([
      this.prisma.earningsDaily.groupBy({
        by: ['reason'],
        where: { creatorId: userId, reason: { in: CREATOR_EARNINGS_REASONS } },
        _sum: { tokens: true },
      }),
      this.prisma.earningsDaily.groupBy({
        by: ['reason'],
        where: {
          creatorId: userId,
          reason: { in: CREATOR_EARNINGS_REASONS },
          day: { gte: monthStart },
        },
        _sum: { tokens: true },
      }),
    ]);
    const byReason = new Map(rows.map((r) => [r.reason, r._sum.tokens ?? 0]));
    return {
      gifts: byReason.get('gift') ?? 0,
      sessions: byReason.get('private_session') ?? 0,
      memberships: byReason.get('membership') ?? 0,
      groupRooms: byReason.get('group_room') ?? 0,
      total: rows.reduce((sum, r) => sum + (r._sum.tokens ?? 0), 0),
      monthTotal: monthRows.reduce((sum, r) => sum + (r._sum.tokens ?? 0), 0),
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
