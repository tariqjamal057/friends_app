import { Body, Controller, Get, Param, Patch, Post, Put, UseGuards } from '@nestjs/common';
import { IsArray, IsBoolean, IsIn, IsInt, IsOptional, IsString, Max, MaxLength, Min, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';
import { StudioService } from './studio.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { AuthUser } from '../auth/auth.types';

class UpdateProfileDto {
  @IsOptional()
  @IsString()
  @MaxLength(60)
  displayName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  bio?: string;

  @IsOptional()
  @IsArray()
  categories?: string[];

  @IsOptional()
  @IsArray()
  subcategories?: string[];

  @IsOptional()
  @IsArray()
  languages?: string[];

  @IsOptional()
  @IsString()
  @MaxLength(64)
  country?: string;

  @IsOptional()
  @IsString()
  @MaxLength(16)
  ageGroup?: string;

  @IsOptional()
  @IsString()
  @MaxLength(32)
  ethnicity?: string;

  @IsOptional()
  @IsString()
  @MaxLength(32)
  bodyType?: string;

  @IsOptional()
  @IsString()
  @MaxLength(32)
  hairColor?: string;

  @IsOptional()
  @IsString()
  @MaxLength(32)
  eyeColor?: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  subculture?: string;

  @IsOptional()
  @IsString()
  birthDate?: string;

  @IsOptional()
  @IsArray()
  interestedIn?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  specifics?: string[];

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => SocialLinkDto)
  socialLinks?: SocialLinkDto[];

  @IsOptional()
  @IsString()
  @MaxLength(500)
  avatarUrl?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  bannerUrl?: string;

  @IsOptional()
  @IsBoolean()
  privateShows?: boolean;
}

export class SocialLinkDto {
  @IsString()
  @MaxLength(40)
  platform!: string;

  @IsString()
  @MaxLength(300)
  url!: string;
}

class TipAmountDto {
  @IsInt()
  @Min(1)
  @Max(100000)
  amountTokens!: number;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  label?: string;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  iconUrl?: string;
}

class UpdateRatesDto {
  @IsOptional()
  @IsInt()
  @Min(0)
  voiceRatePerMinTokens?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  videoRatePerMinTokens?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(500)
  privateRatePerMinTokens?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(500)
  exclusivePrivateRatePerMinTokens?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(500)
  spyingRatePerMinTokens?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(500)
  groupShowRatePerMinTokens?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(5000)
  ticketShowPriceTokens?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  groupRoomPriceTokens?: number;

  @IsOptional()
  @IsBoolean()
  giftsEnabled?: boolean;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => TipAmountDto)
  customTipAmounts?: TipAmountDto[];

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(15)
  scheduleLeadMinutes?: number;
}

class CreatePlanDto {
  @IsString()
  @MaxLength(80)
  name!: string;

  @IsInt()
  @Min(1)
  priceTokens!: number;

  @IsIn(['monthly', 'one_time'])
  period!: 'monthly' | 'one_time';

  @IsOptional()
  @IsArray()
  benefits?: string[];
}

class UpdatePlanDto {
  @IsOptional()
  @IsString()
  @MaxLength(80)
  name?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  priceTokens?: number;

  @IsOptional()
  @IsIn(['monthly', 'one_time'])
  period?: 'monthly' | 'one_time';

  @IsOptional()
  @IsArray()
  benefits?: string[];

  @IsOptional()
  @IsBoolean()
  active?: boolean;
}

class UpdateFiltersDto {
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  wordFilters?: string[];
}

const CHAT_AUDIENCE_VALUES = ['verified_users', 'everyone', 'followers', 'fan_club'] as const;

/**
 * "My Show Settings" — the studio settings console's own write path. Every
 * field is optional so the console can save one card without clobbering the
 * others.
 */
export class UpdateShowSettingsDto {
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  publicActivities?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  privateActivities?: string[];

  @IsOptional()
  @IsBoolean()
  privateShows?: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  offlineStatus?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  coverImageUrl?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  teaserVideoUrl?: string;

  @IsOptional()
  @IsBoolean()
  personalOffersEnabled?: boolean;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(90)
  personalOfferDiscount?: number;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  todayTopic?: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  showGoalLabel?: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(100000000)
  showGoalTokens?: number;

  @IsOptional()
  @IsBoolean()
  xAutopost?: boolean;

  @IsOptional()
  @IsBoolean()
  recordPublic?: boolean;

  @IsOptional()
  @IsBoolean()
  recordPrivate?: boolean;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(500)
  recordPricePerMinToken?: number;

  @IsOptional()
  @IsIn(CHAT_AUDIENCE_VALUES)
  whoCanChat?: (typeof CHAT_AUDIENCE_VALUES)[number];

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(1000000)
  kingOfRoomTokens?: number;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  interactiveToyProvider?: string;
}

@Controller('studio')
@UseGuards(JwtAuthGuard)
export class StudioController {
  constructor(private readonly studio: StudioService) {}

  @Get('overview')
  overview(@CurrentUser() user: AuthUser) {
    return this.studio.overview(user.id);
  }

  @Get('streams')
  streams(@CurrentUser() user: AuthUser) {
    return this.studio.streams(user.id);
  }

  @Put('availability')
  setAvailability(@CurrentUser() user: AuthUser, @Body() body: { isAvailable: boolean }) {
    return this.studio.setAvailability(user.id, Boolean(body?.isAvailable));
  }

  @Put('profile')
  updateProfile(@CurrentUser() user: AuthUser, @Body() dto: UpdateProfileDto) {
    return this.studio.updateProfile(user.id, dto);
  }

  @Get('onboarding')
  onboardingDraft(@CurrentUser() user: AuthUser) {
    return this.studio.onboardingDraft(user.id);
  }

  @Post('onboarding/submit')
  submitOnboarding(@CurrentUser() user: AuthUser, @Body() body: { documentUrl?: string; selfieUrl?: string }) {
    return this.studio.submitOnboarding(user.id, body ?? {});
  }

  @Post('creator/apply')
  apply(@CurrentUser() user: AuthUser, @Body() body: { documentUrl?: string }) {
    return this.studio.submitOnboarding(user.id, { documentUrl: body?.documentUrl });
  }

  @Get('creator/status')
  creatorStatus(@CurrentUser() user: AuthUser) {
    return this.studio.creatorStatus(user.id);
  }

  @Get('moderation/filters')
  moderationFilters(@CurrentUser() user: AuthUser) {
    return this.studio.moderationFilters(user.id);
  }

  @Put('moderation/filters')
  updateModerationFilters(@CurrentUser() user: AuthUser, @Body() dto: UpdateFiltersDto) {
    return this.studio.updateModerationFilters(user.id, dto.wordFilters ?? []);
  }

  @Get('rates')
  rates(@CurrentUser() user: AuthUser) {
    return this.studio.rates(user.id);
  }

  @Put('rates')
  updateRates(@CurrentUser() user: AuthUser, @Body() dto: UpdateRatesDto) {
    return this.studio.updateRates(user.id, dto);
  }

  @Get('show-settings')
  showSettings(@CurrentUser() user: AuthUser) {
    return this.studio.showSettings(user.id);
  }

  @Put('show-settings')
  updateShowSettings(@CurrentUser() user: AuthUser, @Body() dto: UpdateShowSettingsDto) {
    return this.studio.updateShowSettings(user.id, dto);
  }

  @Get('session-requests')
  sessionRequests(@CurrentUser() user: AuthUser) {
    return this.studio.sessionRequests(user.id);
  }

  @Get('earnings')
  earnings(@CurrentUser() user: AuthUser) {
    return this.studio.earnings(user.id);
  }

  @Get('plans')
  plans(@CurrentUser() user: AuthUser) {
    return this.studio.plans(user.id);
  }

  @Post('plans')
  createPlan(@CurrentUser() user: AuthUser, @Body() dto: CreatePlanDto) {
    return this.studio.createPlan(user.id, dto);
  }

  @Patch('plans/:id')
  updatePlan(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() dto: UpdatePlanDto) {
    return this.studio.updatePlan(user.id, id, dto);
  }
}
