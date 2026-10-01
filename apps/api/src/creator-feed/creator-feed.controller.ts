import { Body, Controller, Delete, Get, Param, Post, Query, UseGuards } from '@nestjs/common';
import { Type } from 'class-transformer';
import {
  IsDateString,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  MaxLength,
  Min,
} from 'class-validator';
import { CreatorFeedService } from './creator-feed.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { AuthUser } from '../auth/auth.types';

const MEDIA_TYPES = ['photo', 'video'] as const;
const AUDIENCES = ['public', 'followers', 'fan_club', 'paid'] as const;

class CreatePostDto {
  @IsString()
  @MaxLength(500)
  mediaUrl!: string;

  @IsIn(MEDIA_TYPES)
  mediaType!: (typeof MEDIA_TYPES)[number];

  @IsOptional()
  @IsString()
  @MaxLength(500)
  caption?: string;

  @IsIn(AUDIENCES)
  audience!: (typeof AUDIENCES)[number];

  @IsOptional()
  @IsInt()
  @Min(0)
  priceTokens?: number;

  @IsOptional()
  @IsDateString()
  scheduledFor?: string;
}

class FeedQueryDto {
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

  @IsOptional()
  @IsIn(MEDIA_TYPES)
  mediaType?: (typeof MEDIA_TYPES)[number];

  @IsOptional()
  @IsIn(AUDIENCES)
  audience?: (typeof AUDIENCES)[number];
}

/** Public read of a creator's feed, entitlement-filtered per viewer. */
@Controller('creators/:creatorId/feed')
export class CreatorFeedController {
  constructor(private readonly feed: CreatorFeedService) {}

  @Get()
  list(@Param('creatorId') creatorId: string, @CurrentUser() user?: AuthUser) {
    return this.feed.visibleTo(creatorId, user?.id);
  }

  @Post(':postId/view')
  view(@Param('postId') postId: string) {
    return this.feed.incrementViews(postId);
  }
}

@Controller('studio/feed')
@UseGuards(JwtAuthGuard)
export class StudioFeedController {
  constructor(private readonly feed: CreatorFeedService) {}

  @Get('posts')
  list(@CurrentUser() user: AuthUser, @Query() query: FeedQueryDto) {
    return this.feed.mine(user.id, {
      page: query.page,
      size: query.size,
      mediaType: query.mediaType,
      audience: query.audience as FeedQueryDto['audience'],
    });
  }

  @Post('posts')
  create(@CurrentUser() user: AuthUser, @Body() dto: CreatePostDto) {
    return this.feed.create(user.id, {
      mediaUrl: dto.mediaUrl,
      mediaType: dto.mediaType,
      caption: dto.caption,
      audience: dto.audience as CreatePostDto['audience'],
      priceTokens: dto.priceTokens,
      scheduledFor: dto.scheduledFor,
    });
  }

  @Delete('posts/:id')
  remove(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.feed.remove(user.id, id);
  }
}
