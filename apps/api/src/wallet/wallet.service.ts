import { Injectable } from '@nestjs/common';
import { HttpStatus } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.module';
import { LedgerService } from './ledger.service';
import { AppError } from '../common/app-error';
import { ErrorCode } from '../common/error-codes';
import type {
  CreatorEarnings,
  LedgerDirection,
  LedgerReason,
  PayoutMethod,
  PayoutRequest,
  PaymentOrderStatus,
  TokenLedgerEntry,
  TransactionFilter,
  TransactionMethod,
  TransactionStatus,
  WalletSummary,
  WalletTransactionRow,
} from '@friend-live/contracts';

const LEDGER_SELECT = {
  id: true,
  direction: true,
  amountTokens: true,
  reason: true,
  refType: true,
  refId: true,
  balanceAfter: true,
  createdAt: true,
} as const;

/** A ledger row as Prisma returns it — `createdAt` is still a Date. */
type LedgerRow = Prisma.TokenLedgerGetPayload<{ select: typeof LEDGER_SELECT }>;

const PAYOUT_SELECT = {
  id: true,
  creatorId: true,
  amountInr: true,
  tokens: true,
  status: true,
  method: true,
  destination: true,
  reference: true,
  period: true,
  notes: true,
  requestedAt: true,
  createdAt: true,
  updatedAt: true,
} as const;

/** Reasons that pay a creator, mirroring `CREATOR_REVENUE` in the ledger. */
const EARNINGS_REASONS: LedgerReason[] = ['gift', 'private_session', 'membership', 'group_room'];

/**
 * Payout states that still hold escrowed tokens, so only one can be open at a
 * time. Kept local rather than imported from `@friend-live/contracts` because
 * this package ships raw TypeScript that the CommonJS API build cannot load as
 * a runtime value — the API consumes contracts as types only.
 */
const OPEN_PAYOUT_STATUSES = ['requested', 'pending', 'processing'] as const;

export const MIN_PAYOUT_TOKENS = 1000;
const DEFAULT_PAGE_SIZE = 25;
const MAX_PAGE_SIZE = 100;

/** Mock orders are minted with this prefix when `PAYMENT_ENABLED=false`. */
const MOCK_ORDER_PREFIX = 'mock_order_';

export type { TransactionFilter } from '@friend-live/contracts';

export interface TransactionQuery {
  cursor?: string;
  limit?: number;
  status?: TransactionFilter;
  reason?: LedgerReason;
  from?: string;
  to?: string;
}

@Injectable()
export class WalletService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly ledger: LedgerService,
  ) {}

  async overview(userId: string) {
    const [balance, recent] = await Promise.all([
      this.ledger.balance(userId),
      this.prisma.tokenLedger.findMany({
        where: { userId },
        orderBy: { createdAt: 'desc' },
        take: 20,
        select: LEDGER_SELECT,
      }),
    ]);
    return {
      balance,
      recent: recent.map((e) => ({ ...e, createdAt: e.createdAt.toISOString() })),
    };
  }

  /**
   * Stat strip above the wallet tabs. Every figure is derived here so the
   * client never computes money — the WAL spec is explicit about that.
   */
  async summary(userId: string): Promise<WalletSummary> {
    const monthStart = startOfUtcMonth(new Date());
    const [
      balance,
      spent,
      earnedAll,
      earnedMonth,
      openPayouts,
      lastTopUp,
      tokenRateInr,
    ] = await Promise.all([
      this.ledger.balance(userId),
      this.prisma.spendDaily.aggregate({
        where: { userId, day: { gte: monthStart } },
        _sum: { tokens: true },
      }),
      this.prisma.earningsDaily.aggregate({
        where: { creatorId: userId },
        _sum: { tokens: true },
      }),
      this.prisma.earningsDaily.aggregate({
        where: { creatorId: userId, day: { gte: monthStart } },
        _sum: { tokens: true },
      }),
      this.prisma.payout.findMany({
        where: { creatorId: userId, status: { in: [...OPEN_PAYOUT_STATUSES] } },
        select: { tokens: true, amountInr: true },
      }),
      this.prisma.tokenLedger.findFirst({
        where: { userId, reason: 'purchase' },
        orderBy: { createdAt: 'desc' },
        select: { createdAt: true },
      }),
      this.tokenRateInr(),
    ]);

    // Tokens committed to an open payout were already debited into escrow when
    // the request was raised, so the live balance is the withdrawable figure.
    return {
      balance,
      spentThisMonth: spent._sum.tokens ?? 0,
      earningsTotal: earnedAll._sum.tokens ?? 0,
      earningsThisMonth: earnedMonth._sum.tokens ?? 0,
      pendingPayoutTokens: openPayouts.reduce((sum, p) => sum + (p.tokens ?? 0), 0),
      pendingPayoutInr: openPayouts.reduce((sum, p) => sum + p.amountInr, 0),
      lastTopUpAt: lastTopUp?.createdAt.toISOString() ?? null,
      tokenRateInr,
      withdrawableTokens: balance,
      payoutMinTokens: MIN_PAYOUT_TOKENS,
    };
  }

  /**
   * Per-reason creator revenue, read off the `earnings_daily` rollups that the
   * ledger writes in the same transaction as every credit. `GET /studio/earnings`
   * reads the same rows.
   */
  async earnings(userId: string): Promise<CreatorEarnings> {
    const monthStart = startOfUtcMonth(new Date());
    const [all, month] = await Promise.all([
      this.prisma.earningsDaily.groupBy({
        by: ['reason'],
        where: { creatorId: userId, reason: { in: EARNINGS_REASONS } },
        _sum: { tokens: true },
      }),
      this.prisma.earningsDaily.groupBy({
        by: ['reason'],
        where: { creatorId: userId, reason: { in: EARNINGS_REASONS }, day: { gte: monthStart } },
        _sum: { tokens: true },
      }),
    ]);
    const pick = (rows: typeof all, reason: LedgerReason) => rows.find((r) => r.reason === reason)?._sum.tokens ?? 0;
    return {
      gifts: pick(all, 'gift'),
      sessions: pick(all, 'private_session'),
      memberships: pick(all, 'membership'),
      groupRooms: pick(all, 'group_room'),
      total: all.reduce((sum, r) => sum + (r._sum.tokens ?? 0), 0),
      monthTotal: month.reduce((sum, r) => sum + (r._sum.tokens ?? 0), 0),
    };
  }

  async transactions(userId: string, query: TransactionQuery = {}) {
    const limit = clamp(query.limit ?? DEFAULT_PAGE_SIZE, 1, MAX_PAGE_SIZE);
    const where = buildLedgerWhere(userId, query);

    const items = await this.prisma.tokenLedger.findMany({
      where,
      take: limit,
      skip: query.cursor ? 1 : 0,
      cursor: query.cursor ? { id: query.cursor } : undefined,
      orderBy: { createdAt: 'desc' },
      select: LEDGER_SELECT,
    });

    return {
      items: await this.enrich(items),
      nextCursor: items.length === limit ? items[items.length - 1]!.id : null,
    };
  }

  async transaction(userId: string, id: string) {
    const entry = await this.prisma.tokenLedger.findFirst({
      where: { id, userId },
      select: LEDGER_SELECT,
    });
    if (!entry) {
      throw new AppError({
        status: HttpStatus.NOT_FOUND,
        code: ErrorCode.NOT_FOUND,
        detail: 'Transaction not found.',
      });
    }
    const [row] = await this.enrich([entry]);
    return row!;
  }

  async payouts(userId: string, cursor?: string, limit?: number) {
    const take = clamp(limit ?? DEFAULT_PAGE_SIZE, 1, MAX_PAGE_SIZE);
    const items = await this.prisma.payout.findMany({
      where: { creatorId: userId },
      orderBy: { createdAt: 'desc' },
      take,
      skip: cursor ? 1 : 0,
      cursor: cursor ? { id: cursor } : undefined,
      select: PAYOUT_SELECT,
    });
    return {
      items: items.map(mapPayout),
      nextCursor: items.length === take ? items[items.length - 1]!.id : null,
    };
  }

  /**
   * Creator-raised withdrawal. The tokens move to escrow immediately, so they
   * leave the spendable balance before an admin ever looks at the request —
   * otherwise a creator could request a payout and then spend the same tokens.
   * The rupee amount is left at 0 for the admin to set on settlement.
   */
  async requestPayout(
    userId: string,
    input: { amountTokens: number; method: PayoutMethod; destination?: string },
  ): Promise<PayoutRequest> {
    if (!Number.isInteger(input.amountTokens) || input.amountTokens <= 0) {
      throw new AppError({
        status: HttpStatus.BAD_REQUEST,
        code: ErrorCode.PAYOUT_INVALID_AMOUNT,
        detail: 'Enter a whole number of tokens.',
      });
    }
    if (input.amountTokens < MIN_PAYOUT_TOKENS) {
      throw new AppError({
        status: HttpStatus.BAD_REQUEST,
        code: ErrorCode.PAYOUT_BELOW_MINIMUM,
        detail: `The minimum withdrawal is ${MIN_PAYOUT_TOKENS.toLocaleString()} tokens.`,
      });
    }

    // Two different things block a new request. A creator's own open request
    // keeps the flow to one-at-a-time. An admin-created payout that still holds
    // tokens also blocks, because those tokens are only debited when it settles
    // and would otherwise be promised twice. An admin payout with no token
    // figure is a bookkeeping row only, so it does not reserve anything.
    const open = await this.prisma.payout.findFirst({
      where: {
        creatorId: userId,
        status: { in: [...OPEN_PAYOUT_STATUSES] },
        OR: [{ requestedAt: { not: null } }, { tokens: { gt: 0 } }],
      },
      select: { id: true, requestedAt: true, tokens: true },
    });
    if (open) {
      throw new AppError({
        status: HttpStatus.CONFLICT,
        code: ErrorCode.PAYOUT_ALREADY_PENDING,
        detail: open.requestedAt
          ? 'You already have a payout in progress.'
          : 'A previous payout for you is still being processed.',
      });
    }

    const balance = await this.ledger.balance(userId);
    if (input.amountTokens > balance) {
      throw new AppError({
        status: HttpStatus.BAD_REQUEST,
        code: ErrorCode.INSUFFICIENT_BALANCE,
        detail: `You can withdraw up to ${balance.toLocaleString()} tokens.`,
      });
    }

    const payout = await this.prisma.payout.create({
      data: {
        creatorId: userId,
        amountInr: 0,
        tokens: input.amountTokens,
        status: 'requested',
        method: input.method,
        destination: input.destination?.trim() || null,
        period: currentPeriod(),
        requestedAt: new Date(),
      },
      select: PAYOUT_SELECT,
    });

    try {
      await this.ledger.debit(userId, input.amountTokens, {
        reason: 'payout',
        refType: 'payout',
        refId: payout.id,
        idempotencyKey: `payout:${payout.id}`,
      });
    } catch (e) {
      // The ledger write is the authoritative side of the request; drop the
      // row rather than leave a payout that holds no tokens.
      await this.prisma.payout.delete({ where: { id: payout.id } }).catch(() => undefined);
      throw e;
    }

    return mapPayout(payout);
  }

  /**
   * Adds the payment status and gateway to ledger rows. Purchase rows are
   * linked to their order by refType/refId, which is the only place either
   * value exists; one batched lookup keeps the history table honest without a
   * query per row.
   */
  private async enrich(items: LedgerRow[]): Promise<WalletTransactionRow[]> {
    const orderIds = items
      .filter((e) => e.refType === 'order' && e.refId)
      .map((e) => e.refId as string);
    const orders = orderIds.length
      ? await this.prisma.paymentOrder.findMany({
          where: { id: { in: orderIds } },
          select: { id: true, status: true, razorpayOrderId: true },
        })
      : [];
    const orderMap = new Map(orders.map((o) => [o.id, o]));

    return items.map((e) => {
      const entry: TokenLedgerEntry = {
        ...e,
        direction: e.direction as LedgerDirection,
        reason: e.reason as LedgerReason,
        createdAt: e.createdAt.toISOString(),
      };
      const order = e.refType === 'order' && e.refId ? orderMap.get(e.refId) : undefined;
      if (!order) {
        return { ...entry, method: 'wallet' as TransactionMethod, status: 'settled' as TransactionStatus };
      }
      return {
        ...entry,
        method: (order.razorpayOrderId.startsWith(MOCK_ORDER_PREFIX)
          ? 'mock'
          : 'razorpay') as TransactionMethod,
        status: order.status as PaymentOrderStatus,
        orderId: order.id,
      };
    });
  }

  /**
   * Rupees per token, taken from the cheapest active package. Deriving it from
   * live catalog data keeps the "estimated value" figure honest without a rate
   * table, and it moves automatically when pricing changes.
   */
  private async tokenRateInr(): Promise<number> {
    const packages = await this.prisma.tokenPackage.findMany({
      where: { active: true },
      select: { tokens: true, bonusTokens: true, priceInr: true },
    });
    let best = 0;
    for (const pkg of packages) {
      const total = pkg.tokens + pkg.bonusTokens;
      if (total <= 0 || pkg.priceInr <= 0) continue;
      const rate = pkg.priceInr / total;
      if (best === 0 || rate < best) best = rate;
    }
    return best;
  }
}

function buildLedgerWhere(userId: string, query: TransactionQuery) {
  const where: Record<string, unknown> = { userId };

  switch (query.status) {
    case 'credits':
      where['direction'] = 'credit';
      break;
    case 'debits':
      where['direction'] = 'debit';
      break;
    case 'purchases':
      where['reason'] = 'purchase';
      break;
    default:
      break;
  }

  // An explicit reason wins over the coarse status filter.
  if (query.reason) where['reason'] = query.reason;

  const createdAt: Record<string, Date> = {};
  if (query.from) {
    const from = new Date(query.from);
    if (!Number.isNaN(from.getTime())) createdAt['gte'] = from;
  }
  if (query.to) {
    const to = new Date(query.to);
    if (!Number.isNaN(to.getTime())) createdAt['lte'] = to;
  }
  if (Object.keys(createdAt).length) where['createdAt'] = createdAt;

  return where;
}

function mapPayout(payout: {
  id: string;
  creatorId: string;
  amountInr: number;
  tokens: number | null;
  status: string;
  method: string;
  destination: string | null;
  reference: string | null;
  period: string;
  notes: string | null;
  requestedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}): PayoutRequest {
  return {
    id: payout.id,
    creatorId: payout.creatorId,
    amountInr: payout.amountInr,
    tokens: payout.tokens,
    status: payout.status as PayoutRequest['status'],
    method: payout.method as PayoutMethod,
    destination: payout.destination,
    reference: payout.reference,
    period: payout.period,
    notes: payout.notes,
    requestedAt: payout.requestedAt?.toISOString() ?? null,
    createdAt: payout.createdAt.toISOString(),
    updatedAt: payout.updatedAt.toISOString(),
  };
}

function startOfUtcMonth(now: Date): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
}

function currentPeriod(): string {
  const now = new Date();
  return `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}`;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}
