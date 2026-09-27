import { Body, Controller, Delete, Get, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import {
  IsIn,
  IsInt,
  IsMimeType,
  IsOptional,
  IsString,
  IsUrl,
  IsUUID,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import { MessagesService } from './messages.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { AuthUser } from '../auth/auth.types';
import { MAX_IMAGE_FILE_SIZE } from '../uploads/upload-limits';

class OpenConversationDto {
  @IsUUID()
  creatorId!: string;
}

class ImageAttachmentDto {
  /**
   * Must reference a file this API stored. The service additionally rejects
   * anything that is not a local `/uploads/...` path or an https URL, so a
   * client cannot point a bubble at an arbitrary origin.
   */
  @IsString()
  @MaxLength(2048)
  @IsUrl({ require_protocol: false })
  url!: string;

  @IsOptional()
  @IsMimeType()
  mime?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(20_000)
  width?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(20_000)
  height?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(MAX_IMAGE_FILE_SIZE)
  size?: number;
}

class SendMessageDto {
  @IsString()
  @MaxLength(2000)
  content!: string;

  /**
   * Client-authored kinds only — `gift` and `system` are rejected by the
   * service even if they slip past this allowlist.
   */
  @IsOptional()
  @IsIn(['text', 'emoji', 'image'])
  kind?: 'text' | 'emoji' | 'image';

  @IsOptional()
  @ValidateNested()
  @Type(() => ImageAttachmentDto)
  attachment?: ImageAttachmentDto;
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
    return this.svc.send(user.id, id, {
      content: dto.content,
      kind: dto.kind,
      attachment: dto.attachment ?? null,
    });
  }

  /** Images shared in this conversation, newest first, for the media grid. */
  @Get(':id/media')
  media(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.svc.sharedMedia(user.id, id);
  }

  /** Gifts scoped to this conversation plus the caller's running total. */
  @Get(':id/gifts')
  gifts(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.svc.giftHistory(user.id, id);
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
