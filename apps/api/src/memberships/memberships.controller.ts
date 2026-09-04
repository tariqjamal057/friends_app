import { Body, Controller, Get, Param, Post, UseGuards } from '@nestjs/common';
import { IsUUID } from 'class-validator';
import { MembershipsService } from './memberships.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { AuthUser } from '../auth/auth.types';

class JoinMembershipDto {
  @IsUUID()
  planId!: string;
}

@Controller()
export class MembershipsController {
  constructor(private readonly memberships: MembershipsService) {}

  @Get('creators/:id/plans')
  creatorPlans(@Param('id') creatorId: string) {
    return this.memberships.creatorPlans(creatorId);
  }

  @UseGuards(JwtAuthGuard)
  @Get('memberships')
  list(@CurrentUser() user: AuthUser) {
    return this.memberships.list(user.id);
  }

  @UseGuards(JwtAuthGuard)
  @Get('memberships/:id')
  get(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.memberships.get(user.id, id);
  }

  @UseGuards(JwtAuthGuard)
  @Post('memberships')
  join(@CurrentUser() user: AuthUser, @Body() dto: JoinMembershipDto) {
    return this.memberships.join(user.id, dto.planId);
  }

  @UseGuards(JwtAuthGuard)
  @Post('memberships/:id/cancel')
  cancel(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.memberships.cancel(user.id, id);
  }
}
