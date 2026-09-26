import { Controller, Get, Param, Post, Body, Query, UseGuards } from '@nestjs/common';
import { Type } from 'class-transformer';
import { IsIn, IsInt, IsISO8601, IsOptional, IsString, Max, Min } from 'class-validator';
import { WalletService } from './wallet.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { AuthUser } from '../auth/auth.types';
import type {
  LedgerReason,
  PayoutMethod,
  PayoutRequestInput,
  TransactionFilter,
} from '@friend-live/contracts';

/**
 * Mirrors `PayoutMethod` in the contracts package, which the API can only
 * import as a type (it ships raw TypeScript the CommonJS build cannot load at
 * runtime). Keeping the list here is what `@IsIn` validates against.
 */
const PAYOUT_METHODS: PayoutMethod[] = ['bank_transfer', 'upi', 'paypal'];

const LEDGER_REASONS: LedgerReason[] = [
  'purchase',
  'gift',
  'group_room',
  'private_session',
  'membership',
  'refund',
  'bonus',
  'promo',
  'payout',
];

const TRANSACTION_FILTERS: TransactionFilter[] = ['all', 'credits', 'debits', 'purchases'];

class TransactionsQueryDto {
  @IsOptional()
  @IsString()
  cursor?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number;

  @IsOptional()
  @IsIn(TRANSACTION_FILTERS)
  status?: TransactionFilter;

  @IsOptional()
  @IsIn(LEDGER_REASONS)
  reason?: LedgerReason;

  @IsOptional()
  @IsISO8601()
  from?: string;

  @IsOptional()
  @IsISO8601()
  to?: string;
}

class PayoutsQueryDto {
  @IsOptional()
  @IsString()
  cursor?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number;
}

class RequestPayoutDto implements PayoutRequestInput {
  @Type(() => Number)
  @IsInt()
  @Min(1)
  amountTokens!: number;

  @IsIn(PAYOUT_METHODS)
  method!: PayoutMethod;

  @IsOptional()
  @IsString()
  destination?: string;
}

@Controller('wallet')
@UseGuards(JwtAuthGuard)
export class WalletController {
  constructor(private readonly wallet: WalletService) {}

  @Get()
  overview(@CurrentUser() user: AuthUser) {
    return this.wallet.overview(user.id);
  }

  /** Stat strip above the wallet tabs — every figure computed server-side. */
  @Get('summary')
  summary(@CurrentUser() user: AuthUser) {
    return this.wallet.summary(user.id);
  }

  /** Per-reason creator revenue, for the earnings panel. */
  @Get('earnings')
  earnings(@CurrentUser() user: AuthUser) {
    return this.wallet.earnings(user.id);
  }

  @Get('transactions')
  transactions(@CurrentUser() user: AuthUser, @Query() query: TransactionsQueryDto) {
    return this.wallet.transactions(user.id, query);
  }

  @Get('transactions/:id')
  transaction(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.wallet.transaction(user.id, id);
  }

  @Get('payouts')
  payouts(@CurrentUser() user: AuthUser, @Query() query: PayoutsQueryDto) {
    return this.wallet.payouts(user.id, query.cursor, query.limit);
  }

  /**
   * Raises a withdrawal request. Tokens move to escrow as part of this call so
   * they cannot be spent again while the request is open.
   */
  @Post('payouts')
  requestPayout(@CurrentUser() user: AuthUser, @Body() dto: RequestPayoutDto) {
    return this.wallet.requestPayout(user.id, dto);
  }
}
