import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { IsBoolean, IsInt, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';
import { StreamsService } from './streams.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { OptionalJwtAuthGuard } from '../auth/guards/optional-jwt-auth.guard';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { AuthUser } from '../auth/auth.types';
import type { RoomType } from '@friend-live/contracts';

class CreateStreamDto {
  // One-click go-live: every field is optional; the server fills sensible
  // defaults from the creator's profile so no form is required.
  @IsOptional()
  @IsString()
  @MaxLength(120)
  title?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsString()
  categoryId?: string;

  @IsOptional()
  @IsString()
  language?: string;

  @IsOptional()
  @IsString()
  type?: RoomType;

  @IsOptional()
  @IsInt()
  @Min(0)
  priceTokens?: number;
}

class CreateGroupDto {
  @IsInt()
  @Min(1)
  priceTokens!: number;

  @IsOptional()
  @IsBoolean()
  schedule?: boolean;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(15)
  leadMinutes?: number;
}

@Controller()
export class StreamsController {
  constructor(private readonly streams: StreamsService) {}

  @Get('discover')
  discover(
    @Query('cursor') cursor?: string,
    @Query('category') category?: string,
    @Query('subcategory') subcategory?: string,
    @Query('sort') sort?: string,
    @Query('language') language?: string,
    @Query('maxPrice') maxPrice?: string,
    @Query('live') live?: string,
    @Query('country') country?: string,
    @Query('ageGroup') ageGroup?: string,
    @Query('ethnicity') ethnicity?: string,
    @Query('bodyType') bodyType?: string,
    @Query('hairColor') hairColor?: string,
    @Query('privateShows') privateShows?: string,
    @Query('popular') popular?: string,
  ) {
    return this.streams.discover({
      cursor: cursor || undefined,
      category: category || undefined,
      subcategory: subcategory || undefined,
      sort: sort || undefined,
      language: language || undefined,
      maxPrice: maxPrice !== undefined && maxPrice !== '' ? Number(maxPrice) : undefined,
      live: live === 'true' || live === '1',
      country: country || undefined,
      ageGroup: ageGroup || undefined,
      ethnicity: ethnicity || undefined,
      bodyType: bodyType || undefined,
      hairColor: hairColor || undefined,
      privateShows: privateShows === 'true' || privateShows === '1' ? true : privateShows === 'false' || privateShows === '0' ? false : undefined,
      popular: popular === 'true' || popular === '1' ? true : popular === 'false' || popular === '0' ? false : undefined,
    });
  }

  @Get('category-feed')
  categoryFeed(
    @Query('category') category?: string,
    @Query('cursor') cursor?: string,
    @Query('take') take?: string,
  ) {
    return this.streams.categoryFeed({
      category: category || undefined,
      cursor: cursor || undefined,
      take: take ? Number(take) : undefined,
    });
  }

  // --- Phase 3: discovery ---

  @Get('discover/sections')
  @UseGuards(OptionalJwtAuthGuard)
  homeSections(
    @CurrentUser() user?: AuthUser,
    @Query('category') category?: string,
    @Query('language') language?: string,
    @Query('live') live?: string,
    @Query('sort') sort?: string,
  ) {
    return this.streams.homeSections(category || undefined, user?.id, {
      language: language || undefined,
      live: live === 'true' || live === '1',
      sort: sort || undefined,
    });
  }

  @Get('streams/live-now')
  @UseGuards(JwtAuthGuard)
  liveNow(@CurrentUser() user: AuthUser) {
    return this.streams.liveNow(user.id);
  }

  @Get('trending')
  trending() {
    return this.streams.trending();
  }

  @Get('recommendations')
  @UseGuards(JwtAuthGuard)
  recommendations(@CurrentUser() user: AuthUser, @Query('exclude') exclude?: string) {
    return this.streams.recommendations(user.id, exclude);
  }

  @Get('recommendations/creators')
  @UseGuards(JwtAuthGuard)
  recommendedCreators(@CurrentUser() user: AuthUser) {
    return this.streams.recommendedCreators(user.id);
  }

  @Get('categories/:slug/streams')
  categoryStreams(@Param('slug') slug: string, @Query('sort') sort?: string) {
    return this.streams.categoryStreams(slug, sort);
  }

  @Get('search/filters')
  searchFilters(@Query('category') category?: string) {
    return this.streams.searchFilters(category);
  }

  @Get('search')
  search(@Query('q') q: string, @Query('type') type?: string) {
    return this.streams.search(q, type);
  }

  @Get('streams/live')
  live() {
    return this.streams.live();
  }

  @Get('streams/:id')
  get(@Param('id') id: string) {
    return this.streams.get(id);
  }

  @Get('streams/:id/media')
  media(@Param('id') id: string) {
    return this.streams.mediaCapabilities(id);
  }

  @Post('streams')
  @UseGuards(JwtAuthGuard)
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateStreamDto) {
    return this.streams.create(user.id, dto);
  }

  @Patch('streams/:id')
  @UseGuards(JwtAuthGuard)
  update(@Param('id') id: string) {
    // Phase 1: no mutable stream fields beyond creation; reserved for Phase 2.
    return this.streams.get(id);
  }

  @Delete('streams/:id')
  @UseGuards(JwtAuthGuard)
  end(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.streams.end(user.id, id);
  }

  @Post('streams/:id/join')
  @UseGuards(JwtAuthGuard)
  join(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.streams.join(user.id, id);
  }

  @Post('streams/:id/purchase')
  @UseGuards(JwtAuthGuard)
  purchase(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
  ) {
    return this.streams.purchase(user.id, id);
  }

  @Post('streams/:id/leave')
  @UseGuards(JwtAuthGuard)
  leave(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.streams.leave(user.id, id);
  }

  @Post('streams/:id/group')
  @UseGuards(JwtAuthGuard)
  createGroup(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: CreateGroupDto,
  ) {
    return this.streams.createGroup(user.id, id, {
      priceTokens: dto.priceTokens,
      schedule: dto.schedule ?? false,
      leadMinutes: dto.leadMinutes,
    });
  }

  @Get('streams/:id/groups')
  listGroups(@Param('id') id: string) {
    return this.streams.listGroups(id);
  }

  @Delete('streams/:id/group/:groupId')
  @UseGuards(JwtAuthGuard)
  cancelGroup(@CurrentUser() user: AuthUser, @Param('groupId') groupId: string) {
    return this.streams.cancelGroup(user.id, groupId);
  }

  @Get('streams/:id/participants')
  participants(@Param('id') id: string) {
    return this.streams.participants(id);
  }
}
