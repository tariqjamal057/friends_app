import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import { IsIn, IsOptional, IsString, MaxLength } from 'class-validator';
import { UsersService } from './users.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { AuthUser } from '../auth/auth.types';

class UpdateMeDto {
  @IsOptional()
  @IsString()
  displayName?: string;

  @IsOptional()
  @IsString()
  bio?: string;
}

class BlockDto {
  @IsOptional()
  @IsString()
  @MaxLength(200)
  reason?: string;
}

class PreferencesDto {
  @IsOptional()
  @IsIn([true, false])
  autoplay?: boolean;

  @IsOptional()
  @IsIn(['auto', '720p', '480p'])
  defaultQuality?: 'auto' | '720p' | '480p';

  @IsOptional()
  notifications?: Partial<{
    live: boolean;
    gifts: boolean;
    messages: boolean;
    memberships: boolean;
  }>;
}

class PrivacyDto {
  @IsOptional()
  @IsIn(['everyone', 'followers', 'none'])
  dmPolicy?: 'everyone' | 'followers' | 'none';

  @IsOptional()
  @IsIn([true, false])
  showActivityStatus?: boolean;

  @IsOptional()
  @IsIn([true, false])
  showOnLiveDirectory?: boolean;
}

@Controller('users')
export class UsersController {
  constructor(private readonly users: UsersService) {}

  @Get('me')
  @UseGuards(JwtAuthGuard)
  me(@CurrentUser() user: AuthUser) {
    return this.users.me(user.id);
  }

  @Patch('me')
  @UseGuards(JwtAuthGuard)
  update(@CurrentUser() user: AuthUser, @Body() dto: UpdateMeDto) {
    return this.users.update(user.id, dto);
  }

  @Get('handle/:handle')
  creatorByHandle(@Param('handle') handle: string, @CurrentUser() user?: AuthUser) {
    return this.users.creatorByHandle(handle, user?.id);
  }

  @Get(':id/session-rates')
  sessionRates(@Param('id') id: string) {
    return this.users.sessionRates(id);
  }

  @Get(':id')
  publicProfile(@Param('id') id: string) {
    return this.users.publicProfile(id);
  }

  @Get(':id/followers')
  followers(@Param('id') id: string, @Query('cursor') cursor?: string) {
    return this.users.followers(id, cursor);
  }

  @Get(':id/following')
  following(@Param('id') id: string, @Query('cursor') cursor?: string) {
    return this.users.following(id, cursor);
  }

  @Post(':id/follow')
  @UseGuards(JwtAuthGuard)
  follow(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.users.follow(user.id, id);
  }

  @Delete(':id/follow')
  @UseGuards(JwtAuthGuard)
  unfollow(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.users.unfollow(user.id, id);
  }

  // --- Phase 3 ---

  @Post(':id/block')
  @UseGuards(JwtAuthGuard)
  block(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() dto: BlockDto) {
    return this.users.block(user.id, id, dto.reason);
  }

  @Delete(':id/block')
  @UseGuards(JwtAuthGuard)
  unblock(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.users.unblock(user.id, id);
  }

  @Get('me/blocked')
  @UseGuards(JwtAuthGuard)
  blocked(@CurrentUser() user: AuthUser, @Query('cursor') cursor?: string) {
    return this.users.blocked(user.id, cursor);
  }

  @Get('me/preferences')
  @UseGuards(JwtAuthGuard)
  preferences(@CurrentUser() user: AuthUser) {
    return this.users.preferences(user.id);
  }

  @Put('me/preferences')
  @UseGuards(JwtAuthGuard)
  updatePreferences(@CurrentUser() user: AuthUser, @Body() dto: PreferencesDto) {
    return this.users.updatePreferences(user.id, dto);
  }

  @Get('me/privacy')
  @UseGuards(JwtAuthGuard)
  privacy(@CurrentUser() user: AuthUser) {
    return this.users.privacy(user.id);
  }

  @Put('me/privacy')
  @UseGuards(JwtAuthGuard)
  updatePrivacy(@CurrentUser() user: AuthUser, @Body() dto: PrivacyDto) {
    return this.users.updatePrivacy(user.id, dto);
  }
}
