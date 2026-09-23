import { Body, Controller, Delete, Get, Param, Post, UseGuards } from '@nestjs/common';
import { IsInt, IsIn, IsOptional, IsString, MaxLength, Min, Max } from 'class-validator';
import type { AuthUser } from '../auth/auth.types';
import { CreatorContentService } from './creator-content.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { CurrentUser } from '../auth/decorators/current-user.decorator';

const VISIBILITY_VALUES = ['public', 'followers', 'members'] as const;

class CreateVideoDto {
  @IsString()
  @MaxLength(140)
  title!: string;

  @IsString()
  url!: string;

  @IsOptional()
  @IsString()
  thumbnailUrl?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(60 * 60 * 6)
  durationSec?: number;

  @IsOptional()
  @IsIn(VISIBILITY_VALUES)
  visibility?: (typeof VISIBILITY_VALUES)[number];
}

class CreatePhotoDto {
  @IsString()
  url!: string;

  @IsOptional()
  @IsString()
  albumId?: string;

  @IsOptional()
  @IsIn(VISIBILITY_VALUES)
  visibility?: (typeof VISIBILITY_VALUES)[number];
}

class CreateAlbumDto {
  @IsString()
  @MaxLength(60)
  name!: string;

  @IsOptional()
  @IsIn(VISIBILITY_VALUES)
  visibility?: (typeof VISIBILITY_VALUES)[number];
}

/**
 * Public read endpoints for a creator's profile media (CRE-02) plus the
 * creator-side management endpoints used by the studio.
 */
@Controller('creators')
export class CreatorContentController {
  constructor(private readonly content: CreatorContentService) {}

  @Get(':creatorId/videos')
  videos(@Param('creatorId') creatorId: string, @CurrentUser() user?: AuthUser) {
    return this.content.videos(creatorId, user?.id);
  }

  @Get(':creatorId/photos')
  photos(@Param('creatorId') creatorId: string, @CurrentUser() user?: AuthUser) {
    return this.content.photos(creatorId, user?.id);
  }

  @Get(':creatorId/albums')
  albums(@Param('creatorId') creatorId: string, @CurrentUser() user?: AuthUser) {
    return this.content.albums(creatorId, user?.id);
  }

  @Post('videos/:videoId/view')
  viewVideo(@Param('videoId') videoId: string) {
    return this.content.incrementVideoViews(videoId);
  }
}

@Controller('studio/content')
@UseGuards(JwtAuthGuard)
export class StudioContentController {
  constructor(private readonly content: CreatorContentService) {}

  @Post('video')
  createVideo(@CurrentUser() user: AuthUser, @Body() dto: CreateVideoDto) {
    return this.content.createVideo(user.id, dto);
  }

  @Post('photo')
  createPhoto(@CurrentUser() user: AuthUser, @Body() dto: CreatePhotoDto) {
    return this.content.createPhoto(user.id, dto);
  }

  @Post('album')
  createAlbum(@CurrentUser() user: AuthUser, @Body() dto: CreateAlbumDto) {
    return this.content.createAlbum(user.id, dto);
  }

  @Delete('video/:id')
  deleteVideo(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.content.deleteVideo(user.id, id);
  }

  @Delete('photo/:id')
  deletePhoto(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.content.deletePhoto(user.id, id);
  }
}
