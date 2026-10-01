import { Body, Controller, Get, Param, Put, UseGuards } from '@nestjs/common';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsString,
  MaxLength,
  ValidateNested,
} from 'class-validator';
import { BOT_KEYS, BotsService, type BotRuleInput } from './bots.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { AuthUser } from '../auth/auth.types';

const AUDIENCES = [
  'ultimates',
  'fan_club',
  'knights',
  'token_holders',
  'guests',
  'no_tokens',
  'moderators',
  'followers',
] as const;

class RuleDto {
  @IsArray()
  @ArrayMaxSize(8)
  @IsIn(AUDIENCES, { each: true })
  audiences!: (typeof AUDIENCES)[number][];

  @IsString()
  @MaxLength(300)
  message!: string;
}

class SetRulesDto {
  @IsArray()
  @ArrayMaxSize(6)
  @ValidateNested({ each: true })
  @Type(() => RuleDto)
  rules!: RuleDto[];
}

class SetEnabledDto {
  @IsBoolean()
  enabled!: boolean;
}

@Controller('studio/bots')
@UseGuards(JwtAuthGuard)
export class StudioBotsController {
  constructor(private readonly bots: BotsService) {}

  @Get()
  list(@CurrentUser() user: AuthUser) {
    return this.bots.list(user.id);
  }

  @Put(':key/enabled')
  setEnabled(@CurrentUser() user: AuthUser, @Param('key') key: string, @Body() dto: SetEnabledDto) {
    return this.bots.setEnabled(user.id, key as (typeof BOT_KEYS)[number], dto.enabled);
  }

  @Put(':key/rules')
  setRules(@CurrentUser() user: AuthUser, @Param('key') key: string, @Body() dto: SetRulesDto) {
    return this.bots.setRules(
      user.id,
      key as (typeof BOT_KEYS)[number],
      dto.rules.map((r) => ({
        audiences: r.audiences as unknown as BotRuleInput['audiences'],
        message: r.message,
      })),
    );
  }
}
