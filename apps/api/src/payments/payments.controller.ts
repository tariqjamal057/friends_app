import { Body, Controller, Get, Headers, Param, Post, RawBodyRequest, Req, UseGuards } from '@nestjs/common';
import { IsOptional, IsString } from 'class-validator';
import { PaymentsService } from './payments.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { AuthUser } from '../auth/auth.types';
import type { Request } from 'express';

class CreateOrderDto {
  @IsString()
  packageId!: string;
}

class ConfirmOrderDto {
  @IsString()
  razorpayOrderId!: string;

  @IsString()
  razorpayPaymentId!: string;

  @IsOptional()
  @IsString()
  razorpaySignature?: string;
}

@Controller('wallet')
export class PaymentsController {
  constructor(private readonly payments: PaymentsService) {}

  @Get('packages')
  packages() {
    return this.payments.packages();
  }

  /** Drives the payment-method step, so the client never guesses the mode. */
  @Get('payments/config')
  config() {
    return this.payments.config();
  }

  @UseGuards(JwtAuthGuard)
  @Post('orders')
  createOrder(@CurrentUser() user: AuthUser, @Body() dto: CreateOrderDto) {
    return this.payments.createOrder(user.id, dto.packageId);
  }

  @UseGuards(JwtAuthGuard)
  @Post('orders/:id/confirm')
  confirmOrder(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() dto: ConfirmOrderDto) {
    return this.payments.confirmOrder(user.id, id, dto);
  }

  @Post('webhook')
  webhook(@Req() req: RawBodyRequest<Request>, @Headers('x-razorpay-signature') signature?: string) {
    return this.payments.handleWebhook(req.rawBody?.toString() ?? '', signature ?? '');
  }
}
