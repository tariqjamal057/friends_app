import { Body, Controller, Get, Param, Patch, Post, UseGuards } from '@nestjs/common';
import { IsBoolean, IsIn, IsInt, IsISO8601, IsOptional, IsString, Max, MaxLength, Min, MinLength } from 'class-validator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { AuthUser } from '../auth/auth.types';
import { CallsService } from './calls.service';

class CreateCallDto {
  @IsIn(['one_to_one', 'group'])
  mode!: 'one_to_one' | 'group';

  @IsIn(['voice', 'video'])
  kind!: 'voice' | 'video';

  @IsString()
  @MinLength(3)
  @MaxLength(120)
  title!: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  pricePerMinTokens?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  entryTokens?: number;

  @IsOptional()
  @IsInt()
  @Min(5)
  @Max(240)
  durationMin?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(100)
  maxSeats?: number;

  @IsISO8601()
  scheduledAt!: string;
}

class UpdateCallDto {
  @IsOptional()
  @IsString()
  @MinLength(3)
  @MaxLength(120)
  title?: string;

  @IsOptional()
  @IsISO8601()
  scheduledAt?: string;

  @IsOptional()
  @IsInt()
  @Min(5)
  @Max(240)
  durationMin?: number;

  @IsOptional()
  @IsBoolean()
  cancel?: boolean;
}

@Controller('calls')
@UseGuards(JwtAuthGuard)
export class CallsController {
  constructor(private readonly calls: CallsService) {}

  // --- creator ---

  @Get('mine')
  mine(@CurrentUser() user: AuthUser) {
    return this.calls.listForCreator(user.id);
  }

  @Post()
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateCallDto) {
    return this.calls.create(user.id, dto);
  }

  @Patch(':id')
  update(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() dto: UpdateCallDto) {
    return this.calls.update(user.id, id, dto);
  }

  @Post(':id/start')
  start(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.calls.start(user.id, id);
  }

  @Post(':id/end')
  end(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.calls.end(user.id, id);
  }

  // --- viewer ---

  @Get('creator/:creatorId')
  forCreator(@CurrentUser() user: AuthUser, @Param('creatorId') creatorId: string) {
    return this.calls.listForViewer(creatorId, user.id);
  }

  @Post(':id/book')
  book(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.calls.book(user.id, id);
  }

  @Post(':id/unbook')
  unbook(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.calls.unbook(user.id, id);
  }

  @Post(':id/join')
  join(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.calls.join(user.id, id);
  }
}
