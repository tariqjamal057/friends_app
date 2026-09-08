import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { HttpStatus, Logger } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type { LedgerDirection, LedgerReason } from '@friend-live/contracts';
import { PrismaService } from '../prisma/prisma.module';
import { AuditService } from '../audit/audit.service';
import { AppError } from '../common/app-error';
import { ErrorCode } from '../common/error-codes';
import { InternalEvent } from '../common/events';

export interface LedgerResult {
  entry: Prisma.TokenLedgerGetPayload<Record<string, never>>;
  /** True when this idempotency key was already applied (replay). */
  replayed: boolean;
}

export interface LedgerEntryOptions {
  reason: LedgerReason;
  refType?: string;
  refId?: string;
  idempotencyKey: string;
}

export interface TransferOptions {
  reason: LedgerReason;
  refType?: string;
  refId?: string;
  /** Root idempotency key; the two sides are keyed `${key}:out` / `${key}:in`. */
  idempotencyKey: string;
}

export interface TransferResult {
  replayed: boolean;
  debit: Prisma.TokenLedgerGetPayload<Record<string, never>>;
  credit: Prisma.TokenLedgerGetPayload<Record<string, never>>;
}

/** Reasons that represent creator revenue — mirrored credits of a spend. */
const CREATOR_REVENUE: LedgerReason[] = ['gift', 'group_room', 'private_session', 'membership'];

const RECONCILE_INTERVAL_MS = 6 * 60 * 60 * 1000;

/**
 * Server-authoritative token ledger. All balances are derived from ledger
 * entries; a per-entry `balanceAfter` snapshot is stored for fast reads.
 * Idempotency is guaranteed by the unique `idempotencyKey`.
 *
 * Money movement between users goes through `transfer()`, which writes the
 * viewer debit and creator credit inside ONE transaction with paired
 * idempotency keys — tokens can never be created or destroyed between
 * users, and every movement is traceable via `refType`/`refId`.
 *
 * Every write also bumps the `SpendDaily` / `EarningsDaily` rollups in the
 * same transaction so dashboards never need to scan the ledger.
 */
@Injectable()
export class LedgerService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(LedgerService.name);
  private reconcileTimer?: NodeJS.Timeout;

  constructor(
    private readonly prisma: PrismaService,
    private readonly events: EventEmitter2,
    private readonly audit: AuditService,
  ) {}

  onModuleInit() {
    this.reconcileTimer = setInterval(() => {
      void this.reconcile().catch((e) => this.logger.warn(`reconcile failed: ${(e as Error).message}`));
    }, RECONCILE_INTERVAL_MS);
  }

  onModuleDestroy() {
    if (this.reconcileTimer) clearInterval(this.reconcileTimer);
  }

  async balance(userId: string): Promise<number> {
    return this.computeBalance(this.prisma, userId);
  }

  async credit(userId: string, amountTokens: number, opts: LedgerEntryOptions): Promise<LedgerResult> {
    return this.apply(userId, 'credit', amountTokens, opts);
  }

  async debit(userId: string, amountTokens: number, opts: LedgerEntryOptions): Promise<LedgerResult> {
    return this.apply(userId, 'debit', amountTokens, opts);
  }

  /**
   * Atomic double-entry: debit `from` and credit `to` in one transaction.
   * Either both entries land or neither does; replays are fully idempotent
   * via the paired idempotency keys.
   */
  async transfer(fromUserId: string, toUserId: string, amountTokens: number, opts: TransferOptions): Promise<TransferResult> {
    if (amountTokens <= 0) {
      throw new AppError({
        status: HttpStatus.BAD_REQUEST,
        code: ErrorCode.VALIDATION_FAILED,
        detail: 'Transfer amount must be positive.',
      });
    }
    const outKey = `${opts.idempotencyKey}:out`;
    const inKey = `${opts.idempotencyKey}:in`;

    try {
      const { debit, credit } = await this.prisma.$transaction(async (tx) => {
        const fromBalance = await this.computeBalance(tx, fromUserId);
        if (fromBalance < amountTokens) {
          throw new AppError({
            status: HttpStatus.PAYMENT_REQUIRED,
            code: ErrorCode.INSUFFICIENT_BALANCE,
            detail: 'Insufficient token balance.',
          });
        }
        const toBalance = await this.computeBalance(tx, toUserId);
        const debit = await tx.tokenLedger.create({
          data: {
            userId: fromUserId,
            direction: 'debit',
            amountTokens,
            reason: opts.reason,
            refType: opts.refType,
            refId: opts.refId,
            balanceAfter: fromBalance - amountTokens,
            idempotencyKey: outKey,
          },
        });
        const credit = await tx.tokenLedger.create({
          data: {
            userId: toUserId,
            direction: 'credit',
            amountTokens,
            reason: opts.reason,
            refType: opts.refType,
            refId: opts.refId,
            balanceAfter: toBalance + amountTokens,
            idempotencyKey: inKey,
          },
        });
        await this.bumpRollups(tx, fromUserId, toUserId, amountTokens, opts.reason);
        return { debit, credit };
      });
      this.emitBalance(fromUserId);
      this.emitBalance(toUserId);
      return { replayed: false, debit, credit };
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
        const [debit, credit] = await Promise.all([
          this.prisma.tokenLedger.findUnique({ where: { idempotencyKey: outKey } }),
          this.prisma.tokenLedger.findUnique({ where: { idempotencyKey: inKey } }),
        ]);
        if (debit && credit) return { replayed: true, debit, credit };
        // Half-applied pair from a crash between the unique index and the
        // second insert cannot exist (same transaction) — surface loudly.
        this.logger.error(`ledger transfer half-state for key ${opts.idempotencyKey}`);
      }
      throw err;
    }
  }

  private async apply(
    userId: string,
    direction: LedgerDirection,
    amountTokens: number,
    opts: LedgerEntryOptions,
  ): Promise<LedgerResult> {
    try {
      const entry = await this.prisma.$transaction(async (tx) => {
        const balance = await this.computeBalance(tx, userId);
        if (direction === 'debit' && balance < amountTokens) {
          throw new AppError({
            status: HttpStatus.PAYMENT_REQUIRED,
            code: ErrorCode.INSUFFICIENT_BALANCE,
            detail: 'Insufficient token balance.',
          });
        }
        const created = await tx.tokenLedger.create({
          data: {
            userId,
            direction,
            amountTokens,
            reason: opts.reason,
            refType: opts.refType,
            refId: opts.refId,
            balanceAfter: direction === 'credit' ? balance + amountTokens : balance - amountTokens,
            idempotencyKey: opts.idempotencyKey,
          },
        });
        if (direction === 'debit') {
          await this.bumpDaily(tx, 'spendDaily', userId, amountTokens, opts.reason);
        } else if (CREATOR_REVENUE.includes(opts.reason)) {
          await this.bumpDaily(tx, 'earningsDaily', userId, amountTokens, opts.reason);
        }
        return created;
      });
      this.emitBalance(userId);
      return { entry, replayed: false };
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
        // Idempotent replay: return the previous entry.
        const existing = await this.prisma.tokenLedger.findUnique({
          where: { idempotencyKey: opts.idempotencyKey },
        });
        if (existing) return { entry: existing, replayed: true };
      }
      throw err;
    }
  }

  private async bumpRollups(
    tx: Prisma.TransactionClient,
    fromUserId: string,
    toUserId: string,
    amountTokens: number,
    reason: LedgerReason,
  ) {
    await this.bumpDaily(tx, 'spendDaily', fromUserId, amountTokens, reason);
    if (CREATOR_REVENUE.includes(reason)) {
      await this.bumpDaily(tx, 'earningsDaily', toUserId, amountTokens, reason);
    }
  }

  private async bumpDaily(
    tx: Prisma.TransactionClient,
    model: 'spendDaily' | 'earningsDaily',
    userId: string,
    amountTokens: number,
    reason: LedgerReason,
  ) {
    const day = new Date();
    day.setUTCHours(0, 0, 0, 0);
    if (model === 'spendDaily') {
      await tx.spendDaily.upsert({
        where: { userId_day_reason: { userId, day, reason } },
        create: { userId, day, reason, tokens: amountTokens },
        update: { tokens: { increment: amountTokens } },
      });
    } else {
      await tx.earningsDaily.upsert({
        where: { creatorId_day_reason: { creatorId: userId, day, reason } },
        create: { creatorId: userId, day, reason, tokens: amountTokens },
        update: { tokens: { increment: amountTokens } },
      });
    }
  }

  /**
   * Integrity sweep over the last 24h: every creator-revenue debit must have
   * a mirrored credit (and vice versa), and the daily rollups must match the
   * ledger. Drift is written to the audit log for the admin dashboard.
   */
  async reconcile() {
    const since = new Date(Date.now() - 24 * 60 * 60 * 1000);

    // Pair the two sides of every transfer: for each ref the sum of debits
    // must equal the sum of credits — the transfer() guarantee.
    const debitSums = await this.prisma.tokenLedger.groupBy({
      by: ['refId'],
      where: { createdAt: { gte: since }, reason: { in: CREATOR_REVENUE }, direction: 'debit', refId: { not: null } },
      _sum: { amountTokens: true },
    });
    const creditSums = await this.prisma.tokenLedger.groupBy({
      by: ['refId'],
      where: { createdAt: { gte: since }, reason: { in: CREATOR_REVENUE }, direction: 'credit', refId: { not: null } },
      _sum: { amountTokens: true },
    });
    const creditMap = new Map(creditSums.map((c) => [c.refId, c._sum.amountTokens ?? 0]));
    for (const d of debitSums) {
      const credited = creditMap.get(d.refId) ?? 0;
      const debited = d._sum.amountTokens ?? 0;
      if (debited !== credited) {
        await this.audit.log({
          action: 'ledger.reconcile_drift',
          entityType: 'token_ledger',
          entityId: d.refId ?? undefined,
          meta: { window: since.toISOString(), debited, credited },
        });
      }
    }

    // Rollup mirrors must match the ledger for the window.
    const spendRows = await this.prisma.spendDaily.groupBy({
      by: ['userId'],
      where: { day: { gte: new Date(since.toDateString()) } },
      _sum: { tokens: true },
    });
    for (const row of spendRows) {
      const ledgerSum = await this.prisma.tokenLedger.aggregate({
        where: {
          userId: row.userId,
          direction: 'debit',
          createdAt: { gte: since },
        },
        _sum: { amountTokens: true },
      });
      const diff = (row._sum.tokens ?? 0) - (ledgerSum._sum.amountTokens ?? 0);
      if (diff !== 0) {
        await this.audit.log({
          action: 'ledger.reconcile_rollup_drift',
          entityType: 'spend_daily',
          entityId: row.userId,
          meta: { diff, window: since.toISOString() },
        });
      }
    }
  }

  private async computeBalance(
    db: Pick<PrismaService, 'tokenLedger'>,
    userId: string,
  ): Promise<number> {
    const [credits, debits] = await Promise.all([
      db.tokenLedger.aggregate({
        where: { userId, direction: 'credit' },
        _sum: { amountTokens: true },
      }),
      db.tokenLedger.aggregate({
        where: { userId, direction: 'debit' },
        _sum: { amountTokens: true },
      }),
    ]);
    return (credits._sum.amountTokens ?? 0) - (debits._sum.amountTokens ?? 0);
  }

  private async emitBalance(userId: string) {
    const balance = await this.balance(userId);
    this.events.emit(InternalEvent.WalletBalance, { userId, balance });
  }
}
