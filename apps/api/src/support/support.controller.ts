import { Body, Controller, Get, Param, Patch, Post, Query, Req, UseGuards } from '@nestjs/common';
import { IsIn, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import type { Request } from 'express';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { AuthUser } from '../auth/auth.types';
import { SupportService } from './support.service';

class CreateTicketDto {
  @IsString()
  @MinLength(2)
  category!: string;

  @IsString()
  @MinLength(5)
  @MaxLength(140)
  subject!: string;

  @IsString()
  @MinLength(10)
  @MaxLength(4000)
  message!: string;
}

class TicketReplyDto {
  @IsString()
  @MinLength(1)
  @MaxLength(4000)
  message!: string;

  @IsOptional()
  @IsString()
  attachmentUrl?: string;
}

class UpdateTicketDto {
  @IsOptional()
  @IsIn(['open', 'in_progress', 'resolved', 'closed'])
  status?: 'open' | 'in_progress' | 'resolved' | 'closed';

  @IsOptional()
  @IsIn(['low', 'normal', 'high', 'urgent'])
  priority?: 'low' | 'normal' | 'high' | 'urgent';
}

@Controller('support/tickets')
@UseGuards(JwtAuthGuard)
export class SupportController {
  constructor(private readonly support: SupportService) {}

  @Get()
  list(@CurrentUser() user: AuthUser) {
    return this.support.listForUser(user.id);
  }

  @Post()
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateTicketDto) {
    return this.support.create(user.id, dto);
  }

  @Get(':id')
  detail(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    const isStaff = ['admin', 'support', 'moderator'].includes(user.role);
    return this.support.detail(id, user.id, isStaff);
  }

  @Post(':id/messages')
  reply(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: TicketReplyDto,
  ) {
    const isStaff = ['admin', 'support', 'moderator'].includes(user.role);
    return this.support.reply(id, user.id, isStaff, dto);
  }
}

@Controller('admin/tickets')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('admin', 'support')
export class AdminTicketsController {
  constructor(private readonly support: SupportService) {}

  @Get()
  list(@Query('status') status?: string, @Query('cursor') cursor?: string) {
    const valid = ['open', 'in_progress', 'resolved', 'closed'] as const;
    return this.support.adminList({
      status: valid.includes(status as never) ? (status as never) : undefined,
      cursor,
    });
  }

  @Patch(':id')
  update(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: UpdateTicketDto,
    @Req() req: Request,
  ) {
    return this.support.update(id, user.id, dto, req.ip);
  }
}
