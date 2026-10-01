import { Injectable } from '@nestjs/common';
import { HttpStatus } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.module';
import { AppError } from '../common/app-error';
import { ErrorCode } from '../common/error-codes';

/**
 * Reward ladder for a referred creator, in tokens. Thresholds are on the
 * referrer's TOTAL signed-up referral count, so a creator is always paid the
 * band they have reached rather than the band of the latest single signup.
 */
const REWARD_TIERS = [
  { min: 16, label: '16+ creators', tokens: 1200 },
  { min: 6, label: '6–15 creators', tokens: 800 },
  { min: 1, label: '1–5 creators', tokens: 500 },
] as const;

const BASE_REWARD = 500;

/** Share of a referred creator's own earnings, paid for six months. */
const EARNINGS_SHARE_PCT = 2;
const EARNINGS_SHARE_DAYS = 180;

function tierFor(signedUp: number) {
  return REWARD_TIERS.find((t) => signedUp >= t.min) ?? { min: 0, label: '0 creators', tokens: 0 };
}

@Injectable()
export class ReferralService {
  constructor(private readonly prisma: PrismaService) {}

  private async profile(userId: string) {
    const profile = await this.prisma.creatorProfile.findUnique({ where: { userId } });
    if (!profile) {
      throw new AppError({
        status: HttpStatus.FORBIDDEN,
        code: ErrorCode.FORBIDDEN,
        detail: 'Only creators can use the referral program.',
      });
    }
    return profile;
  }

  /**
   * The creator's personal invite link. The code is derived from the handle
   * the studio already owns, so a creator never has a second identity to
   * remember or hand out.
   */
  async link(userId: string) {
    const profile = await this.profile(userId);
    const code = profile.handle.toUpperCase().slice(0, 8);
    return { code, url: `/join?ref=${code}` };
  }

  /**
   * Funnel numbers for the referral hero. Clicks are not tracked server-side
   * (the viewer app fires an analytics event), so the tile reports referrals
   * and conversions only — the copy in the UI says so.
   */
  async summary(userId: string) {
    const [signedUp, wentLive, earned, current] = await Promise.all([
      this.prisma.referral.count({ where: { referrerId: userId } }),
      this.prisma.referral.count({ where: { referrerId: userId, status: 'live' } }),
      this.prisma.referral.aggregate({
        where: { referrerId: userId },
        _sum: { tokensEarned: true },
      }),
      this.prisma.referral.findFirst({
        where: { referrerId: userId },
        orderBy: { createdAt: 'desc' },
        select: { createdAt: true },
      }),
    ]);
    return {
      signedUp,
      wentLive,
      tokensEarned: earned._sum.tokensEarned ?? 0,
      // Shown as a funnel: signed-up → verified → went live.
      verifying: await this.prisma.referral.count({ where: { referrerId: userId, status: 'verifying' } }),
      firstReferralAt: current?.createdAt ?? null,
      tier: tierFor(signedUp),
      earningsSharePct: EARNINGS_SHARE_PCT,
      earningsShareDays: EARNINGS_SHARE_DAYS,
    };
  }

  /** The referral table. One page at a time so a big list stays cheap. */
  async list(userId: string, page = 1, pageSize = 20) {
    const take = Math.min(Math.max(pageSize, 1), 100);
    const skip = Math.max(page - 1, 0) * take;
    const [rows, total] = await Promise.all([
      this.prisma.referral.findMany({
        where: { referrerId: userId },
        orderBy: { createdAt: 'desc' },
        skip,
        take,
        include: {
          referee: {
            select: { displayName: true, avatarUrl: true, handle: true, verificationStatus: true },
          },
        },
      }),
      this.prisma.referral.count({ where: { referrerId: userId } }),
    ]);
    return {
      items: rows.map((r) => ({
        id: r.id,
        displayName: r.referee.displayName ?? 'New creator',
        handle: r.referee.handle,
        avatarUrl: r.referee.avatarUrl,
        joinedAt: r.createdAt,
        status: r.status,
        tokensEarned: r.tokensEarned,
      })),
      total,
      page: Math.max(page, 1),
      pageSize: take,
      pages: Math.max(1, Math.ceil(total / take)),
    };
  }

  /**
   * Record a signup attributed to `code`. Idempotent on the (referrer,
   * referee) pair so a creator re-submitting the form cannot inflate the
   * referrer's funnel. Self-referral is ignored rather than rejected — the
   * signup itself is legitimate, only the reward does not apply.
   */
  async attribute(code: string, refereeId: string): Promise<void> {
    const referrer = await this.prisma.creatorProfile.findUnique({
      where: { handle: code.toLowerCase() },
      select: { userId: true },
    });
    if (!referrer || referrer.userId === refereeId) return;
    await this.prisma.referral.upsert({
      where: { referrerId_refereeId: { referrerId: referrer.userId, refereeId } },
      create: { referrerId: referrer.userId, refereeId, status: 'signed_up' },
      update: {},
    });
  }

  /**
   * Advance a referral's status. Verification moves signed_up → verifying;
   * the first stream moves to live and pays the reward exactly once.
   *
   * The reward band is resolved from the referrer's referral count AFTER
   * this signup is recorded, so the creator sees the ladder they climbed.
   */
  async markStatus(
    refereeId: string,
    status: 'verifying' | 'live',
  ): Promise<void> {
    const referral = await this.prisma.referral.findFirst({ where: { refereeId } });
    if (!referral || referral.status === 'live') return;

    if (status === 'verifying') {
      await this.prisma.referral.update({ where: { id: referral.id }, data: { status: 'verifying' } });
      return;
    }

    const signedUp = await this.prisma.referral.count({ where: { referrerId: referral.referrerId } });
    const reward = tierFor(signedUp).tokens || BASE_REWARD;
    await this.prisma.referral.update({
      where: { id: referral.id },
      data: { status: 'live', wentLiveAt: new Date(), tokensEarned: reward },
    });
  }

  /** The reward table rendered in the settings console's sidebar. */
  tiers() {
    return REWARD_TIERS.map((t) => ({ ...t }));
  }
}
