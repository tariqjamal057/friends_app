import { Body, Controller, Get, Param, Post, Query, UseGuards } from '@nestjs/common';
import { IsIn, IsOptional, IsString, MaxLength } from 'class-validator';
import { ChatService } from './chat.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { AuthUser } from '../auth/auth.types';

class SendMessageDto {
  @IsString()
  @MaxLength(500)
  content: string;

  @IsOptional()
  @IsIn(['text', 'emoji'])
  kind?: 'text' | 'emoji';
}

@Controller('conversations')
export class ChatController {
  constructor(private readonly chat: ChatService) {}

  @Get(':id/messages')
  messages(@Param('id') id: string, @Query('cursor') cursor?: string) {
    return this.chat.getMessages(id, cursor);
  }

  @Post(':id/messages')
  @UseGuards(JwtAuthGuard)
  send(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() dto: SendMessageDto) {
    return this.chat.sendMessage(id, user.id, dto.content, dto.kind ?? 'text');
  }
}
