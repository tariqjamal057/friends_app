import { Body, Controller, Delete, Get, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';
import { MessagesService } from './messages.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { AuthUser } from '../auth/auth.types';

class OpenConversationDto {
  @IsUUID()
  creatorId!: string;
}

class SendMessageDto {
  @IsString()
  @MaxLength(2000)
  content!: string;
}

class MessagesQueryDto {
  @IsOptional()
  @IsString()
  cursor?: string;
}

@Controller('conversations')
@UseGuards(JwtAuthGuard)
export class MessagesController {
  constructor(private readonly svc: MessagesService) {}

  @Get()
  list(@CurrentUser() user: AuthUser) {
    return this.svc.list(user.id);
  }

  @Post()
  open(@CurrentUser() user: AuthUser, @Body() dto: OpenConversationDto) {
    return this.svc.open(user.id, dto.creatorId);
  }

  @Get(':id/messages')
  messages(@CurrentUser() user: AuthUser, @Param('id') id: string, @Query() query: MessagesQueryDto) {
    return this.svc.messages(user.id, id, query.cursor);
  }

  @Post(':id/messages')
  send(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() dto: SendMessageDto) {
    return this.svc.send(user.id, id, dto.content);
  }

  @Patch(':id/read')
  read(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.svc.markRead(user.id, id);
  }

  @Post(':id/block')
  block(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.svc.block(user.id, id);
  }

  @Delete(':id')
  archive(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.svc.archive(user.id, id);
  }
}
