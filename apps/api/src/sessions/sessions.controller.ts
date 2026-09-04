import { Body, Controller, Get, Param, Post, UseGuards } from '@nestjs/common';
import { IsIn, IsUUID } from 'class-validator';
import { SessionsService } from './sessions.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { AuthUser } from '../auth/auth.types';

class RequestSessionDto {
  @IsUUID()
  creatorId!: string;

  @IsIn(['voice', 'video'])
  type!: 'voice' | 'video';
}

@Controller('sessions')
@UseGuards(JwtAuthGuard)
export class SessionsController {
  constructor(private readonly sessions: SessionsService) {}

  @Post()
  request(@CurrentUser() user: AuthUser, @Body() dto: RequestSessionDto) {
    return this.sessions.request(user.id, dto.creatorId, dto.type);
  }

  @Get()
  list(@CurrentUser() user: AuthUser) {
    return this.sessions.list(user.id);
  }

  @Get(':id')
  get(@Param('id') id: string) {
    return this.sessions.get(id);
  }

  @Post(':id/accept')
  accept(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.sessions.accept(user.id, id);
  }

  @Post(':id/decline')
  decline(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.sessions.decline(user.id, id);
  }

  @Post(':id/cancel')
  cancel(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.sessions.cancel(user.id, id);
  }

  @Post(':id/end')
  end(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.sessions.end(user.id, id);
  }

  @Post(':id/reconnect')
  reconnect(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.sessions.reconnect(user.id, id);
  }
}
