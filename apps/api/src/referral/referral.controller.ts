import { Body, Controller, Get, Post, Query, UseGuards } from '@nestjs/common';
import { Type } from 'class-transformer';
import { IsInt, IsOptional, IsString, MaxLength, Min } from 'class-validator';
import { ReferralService } from './referral.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { AuthUser } from '../auth/auth.types';

class AttributeReferralDto {
  @IsString()
  @MaxLength(24)
  code!: string;
}

class ListQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  size?: number;
}

/**
 * Referral program. The public `POST /referral/attribute` is deliberately
 * unauthenticated-adjacent in spirit but still guarded: a signup happens
 * with a session, and the code is a bearer-ish token in a URL, so we only
 * ever create a row — never reveal whether a handle exists.
 */
@Controller('referral')
@UseGuards(JwtAuthGuard)
export class ReferralController {
  constructor(private readonly referrals: ReferralService) {}

  @Post('attribute')
  attribute(@CurrentUser() user: AuthUser, @Body() dto: AttributeReferralDto) {
    return this.referrals.attribute(dto.code, user.id);
  }
}

@Controller('studio/referral')
@UseGuards(JwtAuthGuard)
export class StudioReferralController {
  constructor(private readonly referrals: ReferralService) {}

  @Get('link')
  link(@CurrentUser() user: AuthUser) {
    return this.referrals.link(user.id);
  }

  @Get('summary')
  summary(@CurrentUser() user: AuthUser) {
    return this.referrals.summary(user.id);
  }

  @Get('tiers')
  tiers() {
    return { tiers: this.referrals.tiers() };
  }

  @Get('referrals')
  list(@CurrentUser() user: AuthUser, @Query() query: ListQueryDto) {
    return this.referrals.list(user.id, query.page ?? 1, query.size ?? 20);
  }
}
