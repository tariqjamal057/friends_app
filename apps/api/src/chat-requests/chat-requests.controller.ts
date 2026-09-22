import { Body, Controller, Get, Param, Post, Query, UseGuards } from '@nestjs/common';
import { ChatRequestsService } from './chat-requests.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { AuthUser } from '../auth/auth.types';

@Controller('chat-requests')
@UseGuards(JwtAuthGuard)
export class ChatRequestsController {
  constructor(private readonly chatRequests: ChatRequestsService) {}

  @Get('pending')
  async pending(@CurrentUser() user: AuthUser) {
    return this.chatRequests.pendingForCreator(user.id);
  }

  @Get('mine')
  async mine(@CurrentUser() user: AuthUser, @Query('creatorId') creatorId?: string) {
    return this.chatRequests.mine(user.id, creatorId ?? '');
  }

  @Post()
  async create(@CurrentUser() user: AuthUser, @Body() body: { creatorId: string }) {
    return this.chatRequests.request(user.id, body?.creatorId ?? '');
  }

  @Post(':id/accept')
  async accept(@CurrentUser() user: AuthUser, @Param('id') id?: string) {
    return this.chatRequests.respond(id ?? '', user.id, true);
  }

  @Post(':id/decline')
  async decline(@CurrentUser() user: AuthUser, @Param('id') id?: string) {
    return this.chatRequests.respond(id ?? '', user.id, false);
  }
}
