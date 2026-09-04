import { Body, Controller, Get, Param, Post, Query, Req, UseGuards } from '@nestjs/common';
import { IsIn, IsInt, IsOptional, IsString, Max, Min, MinLength } from 'class-validator';
import type { Request } from 'express';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { AuthUser } from '../auth/auth.types';
import { ReportsService } from './reports.service';

class CreateReportDto {
  @IsIn(['user', 'stream', 'message'])
  targetType!: 'user' | 'stream' | 'message';

  @IsString()
  targetId!: string;

  @IsString()
  @MinLength(3)
  reason!: string;

  @IsOptional()
  @IsString()
  description?: string;
}

class ReportActionDto {
  @IsIn(['warn', 'mute', 'ban', 'block', 'suspend'])
  action!: 'warn' | 'mute' | 'ban' | 'block' | 'suspend';

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(60 * 60 * 24 * 365)
  durationSec?: number;

  @IsString()
  @MinLength(3)
  reason!: string;
}

@Controller('reports')
@UseGuards(JwtAuthGuard)
export class ReportsController {
  constructor(private readonly reports: ReportsService) {}

  @Post()
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateReportDto) {
    return this.reports.create(user.id, dto);
  }
}

@Controller('admin/reports')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('admin', 'moderator')
export class AdminReportsController {
  constructor(private readonly reports: ReportsService) {}

  @Get()
  list(@Query('status') status?: string, @Query('cursor') cursor?: string) {
    const valid = ['open', 'in_review', 'actioned', 'dismissed'] as const;
    return this.reports.adminList({
      status: valid.includes(status as never) ? (status as never) : undefined,
      cursor,
    });
  }

  @Post(':id/action')
  action(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: ReportActionDto,
    @Req() req: Request,
  ) {
    return this.reports.action(user.id, id, dto, req.ip);
  }

  @Post(':id/dismiss')
  dismiss(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() body: { resolution?: string },
    @Req() req: Request,
  ) {
    return this.reports.dismiss(user.id, id, body.resolution ?? 'No violation found.', req.ip);
  }
}
