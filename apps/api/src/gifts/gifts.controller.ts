import { Body, Controller, Get, Headers, Param, Post, UseGuards } from '@nestjs/common';
import { IsString } from 'class-validator';
import { GiftsService } from './gifts.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { AuthUser } from '../auth/auth.types';

class GiftSendDto {
  @IsString()
  giftId!: string;
}

@Controller()
export class GiftsController {
  constructor(private readonly gifts: GiftsService) {}

  @Get('gifts/catalog')
  catalog() {
    return this.gifts.catalog();
  }

  /**
   * Recent tips a creator has received. Public, like the rest of the profile —
   * supporters are named, matching what the live room already broadcasts, so
   * this adds no disclosure beyond what a viewer in the room can see.
   */
  @Get('creators/:id/tips')
  creatorTips(@Param('id') creatorId: string) {
    return this.gifts.creatorTips(creatorId);
  }

  @UseGuards(JwtAuthGuard)
  @Post('streams/:id/gift')
  send(
    @CurrentUser() user: AuthUser,
    @Param('id') roomId: string,
    @Body() dto: GiftSendDto,
    @Headers('idempotency-key') idempotencyKey?: string,
  ) {
    const key = idempotencyKey ?? `${user.id}:${roomId}:${dto.giftId}:${Date.now()}`;
    return this.gifts.send(user.id, roomId, dto.giftId, key);
  }
}
