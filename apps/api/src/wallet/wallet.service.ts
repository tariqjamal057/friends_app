import { Injectable } from '@nestjs/common';
import { HttpStatus } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.module';
import { LedgerService } from './ledger.service';
import { AppError } from '../common/app-error';
import { ErrorCode } from '../common/error-codes';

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

  async transactions(userId: string, cursor?: string) {
    const items = await this.prisma.tokenLedger.findMany({
      where: { userId },
      take: 50,
      skip: cursor ? 1 : 0,
      cursor: cursor ? { id: cursor } : undefined,
      orderBy: { createdAt: 'desc' },
      select: LEDGER_SELECT,
    });
    return {
      items: items.map((e) => ({ ...e, createdAt: e.createdAt.toISOString() })),
      nextCursor: items.length === 50 ? items[items.length - 1]!.id : null,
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
    return { ...entry, createdAt: entry.createdAt.toISOString() };
  }
}
