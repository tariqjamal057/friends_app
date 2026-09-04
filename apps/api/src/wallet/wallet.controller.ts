import { Controller, Get, Param, Query, UseGuards } from '@nestjs/common';
import { IsOptional, IsString } from 'class-validator';
import { WalletService } from './wallet.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { AuthUser } from '../auth/auth.types';

class TransactionsQueryDto {
  @IsOptional()
  @IsString()
  cursor?: string;
}

@Controller('wallet')
@UseGuards(JwtAuthGuard)
export class WalletController {
  constructor(private readonly wallet: WalletService) {}

  @Get()
  overview(@CurrentUser() user: AuthUser) {
    return this.wallet.overview(user.id);
  }

  @Get('transactions')
  transactions(@CurrentUser() user: AuthUser, @Query() query: TransactionsQueryDto) {
    return this.wallet.transactions(user.id, query.cursor);
  }

  @Get('transactions/:id')
  transaction(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.wallet.transaction(user.id, id);
  }
}
