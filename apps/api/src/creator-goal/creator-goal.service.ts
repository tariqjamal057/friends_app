import { Injectable } from '@nestjs/common';
import { HttpStatus } from '@nestjs/common';
import type { CreatorGoal } from '@friend-live/contracts';
import { PrismaService } from '../prisma/prisma.module';
import { LedgerService } from '../wallet/ledger.service';
import { readCreatorGoal } from './read-goal';
import { AppError } from '../common/app-error';
import { ErrorCode } from '../common/error-codes';

@Injectable()
export class CreatorGoalService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly ledger: LedgerService,
  ) {}

  /**
   * Put tokens toward a creator's goal and return the goal as it now stands.
   *
   * Deliberately not routed through `GiftsService`: that path is room-scoped
   * and its custom amounts must match a preset the creator curated. A goal
   * button appears on VODs and profile pages, where there is no room and where
   * the viewer is picking an amount, not choosing a sticker.
   */
  async support(userId: string, creatorId: string, amountTokens: number): Promise<{ goal: CreatorGoal }> {
    if (userId === creatorId) {
      throw new AppError({
        status: HttpStatus.FORBIDDEN,
        code: ErrorCode.CANNOT_SUPPORT_SELF,
        detail: 'You cannot support your own goal.',
      });
    }

    const profile = await this.prisma.creatorProfile.findUnique({
      where: { userId: creatorId },
      select: { userId: true, showGoalLabel: true, showGoalTokens: true, showGoalStartedAt: true },
    });
    if (!profile || profile.showGoalTokens <= 0) {
      throw new AppError({
        status: HttpStatus.NOT_FOUND,
        code: ErrorCode.GOAL_NOT_FOUND,
        detail: 'This creator has no goal running.',
      });
    }

    // The creator's tips setting governs every outbound token movement, goal
    // contributions included — someone who has switched tipping off has said no
    // to being paid here, whatever surface asked.
    const rates = await this.prisma.creatorRates.findUnique({
      where: { creatorId },
      select: { giftsEnabled: true },
    });
    if (rates?.giftsEnabled === false) {
      throw new AppError({
        status: HttpStatus.FORBIDDEN,
        code: ErrorCode.TIPS_DISABLED,
        detail: 'This creator has disabled tips.',
      });
    }

    // Reuse the `gift` reason rather than minting one: it is already a creator
    // revenue reason, so the ledger's rollup bump credits `earnings_daily` and
    // the goal's `raised` figure grows from the same data as every other
    // earnings read. `refType` keeps it attributable as a goal contribution.
    const result = await this.ledger.transfer(userId, creatorId, amountTokens, {
      reason: 'gift',
      refType: 'goal',
      refId: creatorId,
      // A timestamp keeps each tap a distinct, retry-safe transfer while still
      // collapsing a genuine double-submit within the same millisecond.
      idempotencyKey: `goal:${creatorId}:${userId}:${Date.now()}`,
    });

    // A replayed transfer already moved the money, so recording another Gift row
    // would double-count the contribution in the sender's history.
    if (!result.replayed) {
      await this.prisma.gift.create({
        data: {
          roomId: null,
          conversationId: null,
          senderId: userId,
          recipientId: creatorId,
          giftId: null,
          amountTokens,
          idempotencyKey: result.debit.idempotencyKey,
        },
      });
    }

    // Re-read rather than incrementing a local copy, so the bar the viewer sees
    // is the server's own number and cannot drift from the ledger.
    const goal = await readCreatorGoal(this.prisma, profile);
    if (!goal) {
      // The goal was cleared between the check above and this write. The money
      // has already moved and the creator keeps it; there is simply nothing
      // left to credit it against.
      throw new AppError({
        status: HttpStatus.CONFLICT,
        code: ErrorCode.GOAL_NOT_FOUND,
        detail: 'This creator just ended their goal. Your tokens were still sent.',
      });
    }
    return { goal };
  }
}