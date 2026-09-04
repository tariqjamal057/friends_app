import { Injectable } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { HttpStatus } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type { LedgerDirection, LedgerReason } from '@friend-live/contracts';
import { PrismaService } from '../prisma/prisma.module';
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

/**
 * Server-authoritative token ledger. All balances are derived from ledger
 * entries; a per-entry `balanceAfter` snapshot is stored for fast reads.
 * Idempotency is guaranteed by the unique `idempotencyKey`.
 */
@Injectable()
export class LedgerService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly events: EventEmitter2,
  ) {}

  async balance(userId: string): Promise<number> {
    return this.computeBalance(this.prisma, userId);
  }

  async credit(userId: string, amountTokens: number, opts: LedgerEntryOptions): Promise<LedgerResult> {
    return this.apply(userId, 'credit', amountTokens, opts);
  }

  async debit(userId: string, amountTokens: number, opts: LedgerEntryOptions): Promise<LedgerResult> {
    return this.apply(userId, 'debit', amountTokens, opts);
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
        return tx.tokenLedger.create({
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
