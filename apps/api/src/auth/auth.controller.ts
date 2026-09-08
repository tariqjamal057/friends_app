import { Body, Controller, Delete, Get, Param, Post, Req, UseGuards } from '@nestjs/common';
import type { Request } from 'express';
import { UAParser } from 'ua-parser-js';
import { createHash } from 'crypto';
import { AuthService } from './auth.service';
import { JwtAuthGuard } from './guards/jwt-auth.guard';
import { CurrentUser } from './decorators/current-user.decorator';
import type { AuthUser } from './auth.types';
import {
  ChangePasswordDto,
  ForgotPasswordDto,
  LoginDto,
  RefreshDto,
  RegisterDto,
  ResendOtpDto,
  ResetPasswordDto,
  TwoFactorChallengeDto,
  TwoFactorDisableDto,
  TwoFactorVerifyDto,
  VerifyOtpDto,
} from './dto/auth.dto';

interface DeviceInfo {
  deviceType?: string;
  os?: string;
  browser?: string;
  ipHash?: string;
}

function deviceFromRequest(req: Request): DeviceInfo {
  const ua = new UAParser(req.headers['user-agent'] ?? '').getResult();
  return {
    deviceType: ua.device.type ?? 'desktop',
    os: ua.os.name ? `${ua.os.name}${ua.os.version ? ' ' + ua.os.version : ''}` : undefined,
    browser: ua.browser.name ?? undefined,
    ipHash: req.ip ? createHash('sha256').update(req.ip).digest('hex') : undefined,
  };
}

@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Post('register')
  register(@Body() dto: RegisterDto) {
    return this.auth.register(dto);
  }

  @Post('login')
  login(@Body() dto: LoginDto, @Req() req: Request) {
    return this.auth.login(dto, deviceFromRequest(req));
  }

  @Post('2fa/challenge')
  challenge2fa(@Body() dto: TwoFactorChallengeDto) {
    return this.auth.challenge2fa(dto.challengeToken, dto.code);
  }

  @Post('verify-otp')
  verifyOtp(@Body() dto: VerifyOtpDto, @Req() req: Request) {
    return this.auth.verifyOtp(dto, deviceFromRequest(req));
  }

  @Post('resend-otp')
  resendOtp(@Body() dto: ResendOtpDto) {
    return this.auth.resendOtp(dto);
  }

  @Post('forgot-password')
  forgotPassword(@Body() dto: ForgotPasswordDto) {
    return this.auth.forgotPassword(dto);
  }

  @Post('reset-password')
  resetPassword(@Body() dto: ResetPasswordDto) {
    return this.auth.resetPassword(dto);
  }

  @Post('refresh')
  refresh(@Body() dto: RefreshDto) {
    return this.auth.refresh(dto);
  }

  @Post('logout')
  @UseGuards(JwtAuthGuard)
  logout(@CurrentUser() user: AuthUser) {
    return this.auth.logout(user.id);
  }

  // --- Phase 3: account security ---

  @Post('change-password')
  @UseGuards(JwtAuthGuard)
  changePassword(@CurrentUser() user: AuthUser, @Body() dto: ChangePasswordDto) {
    return this.auth.changePassword(user.id, dto.currentPassword, dto.newPassword);
  }

  @Post('2fa/enable')
  @UseGuards(JwtAuthGuard)
  enable2fa(@CurrentUser() user: AuthUser) {
    return this.auth.enable2fa(user.id);
  }

  @Post('2fa/verify')
  @UseGuards(JwtAuthGuard)
  verify2fa(@CurrentUser() user: AuthUser, @Body() dto: TwoFactorVerifyDto) {
    return this.auth.verify2faEnable(user.id, dto.code);
  }

  @Post('2fa/disable')
  @UseGuards(JwtAuthGuard)
  disable2fa(@CurrentUser() user: AuthUser, @Body() dto: TwoFactorDisableDto) {
    return this.auth.disable2fa(user.id, dto.currentPassword);
  }

  @Get('sessions')
  @UseGuards(JwtAuthGuard)
  sessions(@CurrentUser() user: AuthUser) {
    return this.auth.listSessions(user.id);
  }

  @Delete('sessions/:id')
  @UseGuards(JwtAuthGuard)
  revokeSession(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.auth.revokeSession(user.id, id);
  }

  @Delete('sessions')
  @UseGuards(JwtAuthGuard)
  revokeOtherSessions(@CurrentUser() user: AuthUser) {
    return this.auth.revokeOtherSessions(user.id);
  }
}
