import { Body, Controller, Param, Post, UseGuards } from '@nestjs/common';
import { IsInt, Max, Min } from 'class-validator';
import { CreatorGoalService } from './creator-goal.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { AuthUser } from '../auth/auth.types';

class GoalSupportDto {
  /**
   * A free amount rather than one of the creator's gift presets: a goal is a
   * campaign total, not a curated tip menu, so viewers pick what they can give.
   */
  @IsInt()
  @Min(1)
  @Max(1000000)
  amountTokens!: number;
}

@Controller()
export class CreatorGoalController {
  constructor(private readonly goals: CreatorGoalService) {}

  /**
   * Back a creator's goal without a live room in sight.
   *
   * This exists because `POST /streams/:id/gift` is room-scoped, and a goal
   * button sits on VODs and profile pages where no room exists — the exact
   * places someone decides to chip in.
   */
  @UseGuards(JwtAuthGuard)
  @Post('creators/:id/goal-support')
  support(
    @CurrentUser() user: AuthUser,
    @Param('id') creatorId: string,
    @Body() dto: GoalSupportDto,
  ) {
    return this.goals.support(user.id, creatorId, dto.amountTokens);
  }
}