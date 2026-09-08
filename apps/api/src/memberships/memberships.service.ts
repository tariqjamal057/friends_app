import { Injectable } from '@nestjs/common';
import { HttpStatus } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.module';
import { LedgerService } from '../wallet/ledger.service';
import { AppError } from '../common/app-error';
import { ErrorCode } from '../common/error-codes';

@Injectable()
export class MembershipsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly ledger: LedgerService,
  ) {}

  async list(userId: string) {
    const memberships = await this.prisma.membership.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      include: { plan: true },
    });
    return memberships.map((m) => this.serializeMembership(m));
  }

  async get(userId: string, id: string) {
    const membership = await this.prisma.membership.findFirst({
      where: { id, userId },
      include: { plan: true },
    });
    if (!membership) {
      throw new AppError({
        status: HttpStatus.NOT_FOUND,
        code: ErrorCode.MEMBERSHIP_NOT_FOUND,
        detail: 'Membership not found.',
      });
    }
    return this.serializeMembership(membership);
  }

  async join(userId: string, planId: string) {
    const plan = await this.prisma.membershipPlan.findUnique({ where: { id: planId } });
    if (!plan || !plan.active) {
      throw new AppError({
        status: HttpStatus.NOT_FOUND,
        code: ErrorCode.PLAN_NOT_FOUND,
        detail: 'Membership plan not found.',
      });
    }

    const active = await this.prisma.membership.findFirst({
      where: { userId, planId, status: 'active' },
    });
    if (active) {
      throw new AppError({
        status: HttpStatus.CONFLICT,
        code: ErrorCode.ALREADY_MEMBER,
        detail: 'You are already an active member of this plan.',
      });
    }

    const key = `membership:${planId}:${userId}`;
    // Double-entry: membership fee debits the viewer and credits the plan's
    // creator in one transaction.
    const result = await this.ledger.transfer(userId, plan.creatorId, plan.priceTokens, {
      reason: 'membership',
      refType: 'plan',
      refId: planId,
      idempotencyKey: key,
    });

    let membership;
    if (result.replayed) {
      membership = await this.prisma.membership.findFirst({
        where: { userId, planId, status: 'active' },
        include: { plan: true },
      });
      if (!membership) {
        const renewsAt = plan.period === 'monthly' ? new Date(Date.now() + 30 * 24 * 3600 * 1000) : null;
        membership = await this.prisma.membership.create({
          data: { userId, planId, status: 'active', renewsAt },
          include: { plan: true },
        });
      }
    } else {
      const renewsAt = plan.period === 'monthly' ? new Date(Date.now() + 30 * 24 * 3600 * 1000) : null;
      membership = await this.prisma.membership.create({
        data: { userId, planId, status: 'active', renewsAt },
        include: { plan: true },
      });
    }

    return this.serializeMembership(membership);
  }

  async cancel(userId: string, id: string) {
    const membership = await this.prisma.membership.findFirst({ where: { id, userId } });
    if (!membership) {
      throw new AppError({
        status: HttpStatus.NOT_FOUND,
        code: ErrorCode.MEMBERSHIP_NOT_FOUND,
        detail: 'Membership not found.',
      });
    }
    const updated = await this.prisma.membership.update({
      where: { id },
      data: { status: 'cancelled', cancelledAt: new Date() },
      include: { plan: true },
    });
    return this.serializeMembership(updated);
  }

  async creatorPlans(creatorId: string) {
    const plans = await this.prisma.membershipPlan.findMany({
      where: { creatorId, active: true },
      orderBy: { createdAt: 'asc' },
    });
    return plans.map((p) => this.serializePlan(p));
  }

  private serializePlan(plan: { id: string; creatorId: string; name: string; priceTokens: number; period: string; benefitsJson: string | null; active: boolean }) {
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

  private serializeMembership(m: {
    id: string;
    userId: string;
    planId: string;
    status: string;
    startedAt: Date;
    renewsAt: Date | null;
    cancelledAt: Date | null;
    plan: {
      id: string;
      creatorId: string;
      name: string;
      priceTokens: number;
      period: string;
      benefitsJson: string | null;
      active: boolean;
    };
  }) {
    return {
      id: m.id,
      userId: m.userId,
      planId: m.planId,
      plan: this.serializePlan(m.plan),
      status: m.status,
      startedAt: m.startedAt.toISOString(),
      renewsAt: m.renewsAt?.toISOString() ?? null,
      cancelledAt: m.cancelledAt?.toISOString() ?? null,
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
