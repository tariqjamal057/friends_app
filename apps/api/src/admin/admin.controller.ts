import { Body, Controller, Delete, Get, Param, Patch, Post, Put, Query, Req, UseGuards } from '@nestjs/common';
import { IsArray, IsBoolean, IsIn, IsInt, IsOptional, IsString, Max, MaxLength, Min, MinLength } from 'class-validator';
import type { Request } from 'express';
import { Roles } from '../auth/decorators/roles.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { AuthUser } from '../auth/auth.types';
import { AdminService } from './admin.service';

class CreateSubcategoryDto {
  @IsString()
  @MinLength(2)
  name!: string;

  @IsOptional()
  @IsString()
  slug?: string;
}

class CreateGiftDto {
  @IsString()
  @MaxLength(60)
  name!: string;

  @IsOptional()
  @IsString()
  @MaxLength(8)
  iconUrl?: string;

  @IsInt()
  @Min(1)
  tokenPrice!: number;

  @IsOptional()
  @IsBoolean()
  active?: boolean;

  @IsOptional()
  @IsInt()
  @Min(0)
  sortOrder?: number;
}

class UpdateGiftDto {
  @IsOptional()
  @IsString()
  @MaxLength(60)
  name?: string;

  @IsOptional()
  @IsString()
  @MaxLength(8)
  iconUrl?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  tokenPrice?: number;

  @IsOptional()
  @IsBoolean()
  active?: boolean;

  @IsOptional()
  @IsInt()
  @Min(0)
  sortOrder?: number;
}

class UpdateSubcategoryDto {
  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsBoolean()
  active?: boolean;

  @IsOptional()
  @IsInt()
  sortOrder?: number;
}

class UpdateAdminUserDto {
  @IsOptional()
  @IsIn(['active', 'restricted', 'suspended', 'banned'])
  status?: 'active' | 'restricted' | 'suspended' | 'banned';

  @IsOptional()
  @IsIn(['viewer', 'creator', 'moderator', 'support', 'admin'])
  role?: 'viewer' | 'creator' | 'moderator' | 'support' | 'admin';
}

class SetPopularDto {
  @IsBoolean()
  popular!: boolean;
}

class VerificationDecisionDto {
  @IsIn(['approve', 'reject'])
  decision!: 'approve' | 'reject';

  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;
}

class EmergencyStopDto {
  @IsOptional()
  @IsString()
  @MaxLength(300)
  reason?: string;
}

class CreatePayoutDto {
  @IsString()
  creatorId!: string;

  @IsInt()
  @Min(1)
  amountInr!: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  tokens?: number;

  @IsString()
  @MinLength(4)
  period!: string;

  @IsOptional()
  @IsString()
  notes?: string;
}

class UpdatePayoutDto {
  @IsIn(['requested', 'pending', 'processing', 'paid', 'failed'])
  status!: 'requested' | 'pending' | 'processing' | 'paid' | 'failed';

  /** Set when settling a creator-raised request, which is priced at 0 until now. */
  @IsOptional()
  @IsInt()
  @Min(0)
  amountInr?: number;

  @IsOptional()
  @IsString()
  reference?: string;

  @IsOptional()
  @IsString()
  notes?: string;
}

class CreatePackageDto {
  @IsString()
  @MinLength(2)
  name!: string;

  @IsInt()
  @Min(1)
  tokens!: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  bonusTokens?: number;

  @IsInt()
  @Min(1)
  priceInr!: number;

  @IsOptional()
  @IsBoolean()
  popular?: boolean;

  @IsOptional()
  @IsBoolean()
  active?: boolean;
}

class UpdatePackageDto {
  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  tokens?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  bonusTokens?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  priceInr?: number;

  @IsOptional()
  @IsBoolean()
  popular?: boolean;

  @IsOptional()
  @IsBoolean()
  active?: boolean;

  @IsOptional()
  @IsInt()
  sortOrder?: number;
}

class CreateCategoryDto {
  @IsString()
  @MinLength(2)
  name!: string;

  @IsOptional()
  @IsString()
  slug?: string;

  @IsOptional()
  @IsString()
  icon?: string;

  @IsOptional()
  @IsString()
  accentColor?: string;
}

class UpdateCategoryDto {
  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsString()
  icon?: string;

  @IsOptional()
  @IsString()
  accentColor?: string;

  @IsOptional()
  @IsInt()
  sortOrder?: number;

  @IsOptional()
  @IsBoolean()
  active?: boolean;
}

class UpdateFlagDto {
  @IsOptional()
  @IsBoolean()
  enabled?: boolean;

  @IsOptional()
  roles?: string[];

  @IsOptional()
  @IsString()
  description?: string;
}

const SECTION_TYPES = ['top_viewed', 'recently_opened', 'recommendations', 'category', 'subcategory', 'models'] as const;

class CreateHomeSectionDto {
  @IsString()
  @MinLength(2)
  title!: string;

  @IsOptional()
  @IsString()
  slug?: string;

  @IsIn(SECTION_TYPES)
  type!: (typeof SECTION_TYPES)[number];

  @IsOptional()
  @IsString()
  categoryId?: string;

  @IsOptional()
  @IsString()
  subcategoryId?: string;

  @IsOptional()
  creatorIds?: string[];

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(40)
  take?: number;

  @IsOptional()
  @IsInt()
  sortOrder?: number;

  @IsOptional()
  @IsBoolean()
  active?: boolean;
}

class UpdateHomeSectionDto {
  @IsOptional()
  @IsString()
  @MinLength(2)
  title?: string;

  @IsOptional()
  @IsIn(SECTION_TYPES)
  type?: (typeof SECTION_TYPES)[number];

  @IsOptional()
  @IsString()
  categoryId?: string | null;

  @IsOptional()
  @IsString()
  subcategoryId?: string | null;

  @IsOptional()
  creatorIds?: string[];

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(40)
  take?: number;

  @IsOptional()
  @IsInt()
  sortOrder?: number;

  @IsOptional()
  @IsBoolean()
  active?: boolean;
}

class ReorderHomeSectionsDto {
  @IsArray()
  @IsString({ each: true })
  orderedIds!: string[];
}

@Controller('admin')
@UseGuards(JwtAuthGuard, RolesGuard)
export class AdminController {
  constructor(private readonly admin: AdminService) {}

  @Get('me')
  @Roles('admin', 'moderator', 'support')
  me(@CurrentUser() user: AuthUser) {
    return { id: user.id, role: user.role };
  }

  // --- Users ---
  @Get('users')
  @Roles('admin', 'moderator', 'support')
  users(
    @Query('query') query?: string,
    @Query('role') role?: string,
    @Query('status') status?: string,
    @Query('cursor') cursor?: string,
  ) {
    return this.admin.users({ query, role, status, cursor });
  }

  @Get('users/:id')
  @Roles('admin', 'moderator', 'support')
  userDetail(@Param('id') id: string) {
    return this.admin.userDetail(id);
  }

  @Patch('users/:id')
  @Roles('admin')
  updateUser(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: UpdateAdminUserDto,
    @Req() req: Request,
  ) {
    return this.admin.updateUser(user.id, id, dto, req.ip);
  }

  @Patch('users/:id/popular')
  @Roles('admin')
  setPopular(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: SetPopularDto,
    @Req() req: Request,
  ) {
    return this.admin.setPopular(user.id, id, dto.popular, req.ip);
  }

  // --- Creator verification ---
  @Get('verification')
  @Roles('admin', 'moderator')
  verification(@Query('status') status?: string) {
    return this.admin.verificationQueue(status);
  }

  @Get('verification/:userId')
  @Roles('admin', 'moderator')
  verificationDetail(@Param('userId') userId: string) {
    return this.admin.verificationDetail(userId);
  }

  @Post('verification/:userId')
  @Roles('admin', 'moderator')
  decideVerification(
    @CurrentUser() user: AuthUser,
    @Param('userId') userId: string,
    @Body() dto: VerificationDecisionDto,
    @Req() req: Request,
  ) {
    return this.admin.decideVerification(user.id, userId, dto.decision, dto.note, req.ip);
  }

  // --- Live monitor / emergency stop ---
  @Get('streams')
  @Roles('admin', 'moderator')
  liveStreams() {
    return this.admin.liveStreams();
  }

  @Post('streams/:id/stop')
  @Roles('admin', 'moderator')
  emergencyStop(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: EmergencyStopDto,
    @Req() req: Request,
  ) {
    return this.admin.emergencyStop(user.id, id, dto.reason, req.ip);
  }

  // --- Analytics ---
  @Get('analytics')
  @Roles('admin', 'moderator', 'support')
  analytics() {
    return this.admin.analytics();
  }

  // --- Finance ---
  @Get('transactions')
  @Roles('admin')
  transactions(@Query('cursor') cursor?: string) {
    return this.admin.transactions(cursor);
  }

  @Get('payouts')
  @Roles('admin')
  payouts() {
    return this.admin.payouts();
  }

  @Post('payouts')
  @Roles('admin')
  createPayout(@CurrentUser() user: AuthUser, @Body() dto: CreatePayoutDto, @Req() req: Request) {
    return this.admin.createPayout(user.id, dto, req.ip);
  }

  @Patch('payouts/:id')
  @Roles('admin')
  updatePayout(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: UpdatePayoutDto,
    @Req() req: Request,
  ) {
    return this.admin.updatePayout(user.id, id, dto, req.ip);
  }

  // --- Platform tip/gift stickers ---

  @Get('gifts')
  @Roles('admin')
  gifts() {
    return this.admin.gifts();
  }

  @Post('gifts')
  @Roles('admin')
  createGift(@CurrentUser() user: AuthUser, @Body() dto: CreateGiftDto, @Req() req: Request) {
    return this.admin.createGift(user.id, dto, req.ip);
  }

  @Patch('gifts/:id')
  @Roles('admin')
  updateGift(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() dto: UpdateGiftDto, @Req() req: Request) {
    return this.admin.updateGift(user.id, id, dto, req.ip);
  }

  @Delete('gifts/:id')
  @Roles('admin')
  deleteGift(@CurrentUser() user: AuthUser, @Param('id') id: string, @Req() req: Request) {
    return this.admin.deleteGift(user.id, id, req.ip);
  }

  // --- Packages ---
  @Get('packages')
  @Roles('admin')
  packages() {
    return this.admin.packages();
  }

  @Post('packages')
  @Roles('admin')
  createPackage(@CurrentUser() user: AuthUser, @Body() dto: CreatePackageDto, @Req() req: Request) {
    return this.admin.createPackage(user.id, dto, req.ip);
  }

  @Patch('packages/:id')
  @Roles('admin')
  updatePackage(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: UpdatePackageDto,
    @Req() req: Request,
  ) {
    return this.admin.updatePackage(user.id, id, dto, req.ip);
  }

  // --- Categories ---
  @Get('categories')
  @Roles('admin', 'moderator')
  categories() {
    return this.admin.categories();
  }

  @Post('categories')
  @Roles('admin')
  createCategory(@CurrentUser() user: AuthUser, @Body() dto: CreateCategoryDto, @Req() req: Request) {
    return this.admin.createCategory(user.id, dto, req.ip);
  }

  @Patch('categories/:id')
  @Roles('admin')
  updateCategory(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: UpdateCategoryDto,
    @Req() req: Request,
  ) {
    return this.admin.updateCategory(user.id, id, dto, req.ip);
  }

  @Post('categories/:id/subcategories')
  @Roles('admin')
  createSubcategory(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: CreateSubcategoryDto,
    @Req() req: Request,
  ) {
    return this.admin.createSubcategory(user.id, id, dto, req.ip);
  }

  @Patch('subcategories/:id')
  @Roles('admin')
  updateSubcategory(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: UpdateSubcategoryDto,
    @Req() req: Request,
  ) {
    return this.admin.updateSubcategory(user.id, id, dto, req.ip);
  }

  @Delete('subcategories/:id')
  @Roles('admin')
  deleteSubcategory(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Req() req: Request,
  ) {
    return this.admin.deleteSubcategory(user.id, id, req.ip);
  }

  // --- Home sections (dynamic homepage layout) ---
  @Get('sections')
  @Roles('admin', 'moderator')
  homeSections() {
    return this.admin.homeSections();
  }

  @Post('sections')
  @Roles('admin')
  createHomeSection(@CurrentUser() user: AuthUser, @Body() dto: CreateHomeSectionDto, @Req() req: Request) {
    return this.admin.createHomeSection(user.id, dto, req.ip);
  }

  @Patch('sections/:id')
  @Roles('admin')
  updateHomeSection(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: UpdateHomeSectionDto,
    @Req() req: Request,
  ) {
    return this.admin.updateHomeSection(user.id, id, dto, req.ip);
  }

  @Delete('sections/:id')
  @Roles('admin')
  deleteHomeSection(@CurrentUser() user: AuthUser, @Param('id') id: string, @Req() req: Request) {
    return this.admin.deleteHomeSection(user.id, id, req.ip);
  }

  @Post('sections/reorder')
  @Roles('admin')
  reorderHomeSections(@CurrentUser() user: AuthUser, @Body() dto: ReorderHomeSectionsDto, @Req() req: Request) {
    return this.admin.reorderHomeSections(user.id, dto.orderedIds, req.ip);
  }

  // --- Feature flags ---
  @Get('flags')
  @Roles('admin')
  flags() {
    return this.admin.flags();
  }  @Put('flags/:key')
  @Roles('admin')
  updateFlag(
    @CurrentUser() user: AuthUser,
    @Param('key') key: string,
    @Body() dto: UpdateFlagDto,
    @Req() req: Request,
  ) {
    return this.admin.updateFlag(user.id, key, dto, req.ip);
  }

  // --- Audit logs ---
  @Get('audit-logs')
  @Roles('admin')
  auditLogs(@Query('actorId') actorId?: string, @Query('entityType') entityType?: string, @Query('cursor') cursor?: string) {
    return this.admin.auditLogs({ actorId, entityType, cursor });
  }
}
