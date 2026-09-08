import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { HttpStatus } from '@nestjs/common';
import * as bcrypt from 'bcryptjs';
import { createHash, randomBytes, randomInt } from 'node:crypto';
import type { UserRole } from '@friend-live/contracts';
import { OtpPurpose } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.module';
import { AppError } from '../common/app-error';
import { ErrorCode } from '../common/error-codes';
import { ConsoleOtpProvider } from './otp.provider';
import type { JwtPayload } from './auth.types';
import type {
  ForgotPasswordDto,
  LoginDto,
  RefreshDto,
  RegisterDto,
  ResetPasswordDto,
  VerifyOtpDto,
} from './dto/auth.dto';

const OTP_TTL_MS = 10 * 60 * 1000;
const MAX_OTP_ATTEMPTS = 5;

interface TokenPair {
  accessToken: string;
  refreshToken: string;
}

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
    private readonly otpProvider: ConsoleOtpProvider,
  ) {}

  async register(dto: RegisterDto) {
    const creatorInfo = dto.role === 'creator' ? dto.creator : undefined;
    const phone = dto.phone ?? creatorInfo?.phone;
    if (dto.email && (await this.findUserByIdentifier(dto.email))) {
      throw new AppError({
        status: HttpStatus.CONFLICT,
        code: ErrorCode.AUTH_EMAIL_TAKEN,
        detail: 'An account with this email already exists.',
      });
    }
    if (phone && (await this.findUserByIdentifier(phone))) {
      throw new AppError({
        status: HttpStatus.CONFLICT,
        code: ErrorCode.AUTH_PHONE_TAKEN,
        detail: 'An account with this phone number already exists.',
      });
    }
    if (dto.role === 'creator' && dto.email == null) {
      throw new AppError({
        status: HttpStatus.BAD_REQUEST,
        code: ErrorCode.VALIDATION_FAILED,
        detail: 'Models must register with an email address.',
      });
    }
    if (dto.role === 'creator' && (creatorInfo?.age ?? 0) < 18) {
      throw new AppError({
        status: HttpStatus.BAD_REQUEST,
        code: ErrorCode.VALIDATION_FAILED,
        detail: 'Models must be at least 18 years old.',
      });
    }

    const user = await this.prisma.user.create({
      data: {
        email: dto.email,
        phone,
        passwordHash: await bcrypt.hash(dto.password, 10),
        role: dto.role as UserRole,
      },
    });

    if (user.role === 'creator') {
      const handle = await this.uniqueHandle(user.email ?? user.phone ?? user.id);
      await this.prisma.creatorProfile.create({
        data: {
          userId: user.id,
          displayName: creatorInfo?.displayName?.trim() || user.email || 'Creator',
          handle,
          whatsapp: creatorInfo?.whatsapp,
          age: creatorInfo?.age,
          gender: creatorInfo?.gender,
          sexuality: creatorInfo?.sexuality,
          weightKg: creatorInfo?.weightKg,
          bodyType: creatorInfo?.bodyType,
          idDocumentUrl: creatorInfo?.idDocumentUrl,
          idDocumentUploadedAt: creatorInfo?.idDocumentUrl ? new Date() : undefined,
        },
      });
      await this.prisma.creatorRates.create({ data: { creatorId: user.id } });
    }

    const identifier = dto.email ?? dto.phone ?? '';
    await this.issueOtp(user.id, identifier, 'register');
    return { userId: user.id };
  }

  async login(dto: LoginDto, _device?: { deviceType?: string; os?: string; browser?: string; ipHash?: string }) {
    const user = await this.findUserByIdentifier(dto.identifier);
    if (!user || !user.passwordHash) {
      throw this.invalidCredentials();
    }
    const ok = await bcrypt.compare(dto.password, user.passwordHash);
    if (!ok) throw this.invalidCredentials();

    // Every login requires an emailed OTP — no exceptions, no trusted devices.
    await this.issueOtp(user.id, user.email ?? dto.identifier, 'login');
    return {
      userId: user.id,
      requiresOtp: true,
      sentTo: user.email ? this.maskEmail(user.email) : undefined,
    };
  }

  /** Phase 3: second step of 2FA login — verify the emailed code. */
  async challenge2fa(challengeToken: string, code: string) {
    let payload: JwtPayload;
    try {
      payload = await this.jwt.verifyAsync<JwtPayload>(challengeToken);
    } catch {
      throw new AppError({
        status: HttpStatus.UNAUTHORIZED,
        code: ErrorCode.TWO_FACTOR_INVALID,
        detail: 'Login challenge expired. Please sign in again.',
      });
    }
    if (payload.type !== '2fa') {
      throw new AppError({
        status: HttpStatus.UNAUTHORIZED,
        code: ErrorCode.TWO_FACTOR_INVALID,
        detail: 'Invalid login challenge.',
      });
    }
    const user = await this.prisma.user.findUnique({ where: { id: payload.sub } });
    if (!user || !user.twoFactorEnabled) throw this.invalidCredentials();

    await this.verifyOtpCode(user.id, OtpPurpose.two_factor_login, code);

    const tokens = await this.issueTokens(user.id, user.role);
    await this.prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
    return { ...tokens, user: this.toPublicUser(user) };
  }

  async verifyOtp(dto: VerifyOtpDto, device?: { deviceType?: string; os?: string; browser?: string; ipHash?: string }) {
    const user = await this.findUserByIdentifier(dto.identifier);
    if (!user) {
      throw new AppError({
        status: HttpStatus.BAD_REQUEST,
        code: ErrorCode.AUTH_INVALID_OTP,
        detail: 'Invalid verification code.',
      });
    }

    const record = await this.prisma.otpCode.findFirst({
      where: { userId: user.id, purpose: dto.purpose, expiresAt: { gt: new Date() } },
      orderBy: { createdAt: 'desc' },
    });
    if (!record) {
      throw new AppError({
        status: HttpStatus.BAD_REQUEST,
        code: ErrorCode.AUTH_OTP_EXPIRED,
        detail: 'Verification code has expired. Request a new one.',
      });
    }
    if (record.attempts >= MAX_OTP_ATTEMPTS) {
      throw new AppError({
        status: HttpStatus.BAD_REQUEST,
        code: ErrorCode.AUTH_INVALID_OTP,
        detail: 'Too many attempts. Request a new code.',
      });
    }

    const match = await bcrypt.compare(dto.otp, record.hash);
    if (!match) {
      await this.prisma.otpCode.update({
        where: { id: record.id },
        data: { attempts: { increment: 1 } },
      });
      throw new AppError({
        status: HttpStatus.BAD_REQUEST,
        code: ErrorCode.AUTH_INVALID_OTP,
        detail: 'Invalid verification code.',
      });
    }

    await this.prisma.otpCode.deleteMany({ where: { userId: user.id } });

    if (dto.purpose === 'register' || dto.purpose === 'login') {
      const isEmail = dto.identifier.includes('@');
      await this.prisma.user.update({
        where: { id: user.id },
        data: isEmail ? { emailVerified: true } : { phoneVerified: true },
      });
      const tokens = await this.issueTokens(user.id, user.role, undefined, device);
      return { ...tokens, user: this.toPublicUser(user) };
    }

    // reset — return a short-lived reset token to complete the flow
    const resetToken = randomBytes(32).toString('hex');
    await this.prisma.passwordReset.create({
      data: {
        userId: user.id,
        tokenHash: this.hashToken(resetToken),
        expiresAt: new Date(Date.now() + OTP_TTL_MS),
      },
    });
    return { resetToken };
  }

  async resendOtp(dto: { identifier: string; purpose: 'register' | 'login' | 'reset' }) {
    const user = await this.findUserByIdentifier(dto.identifier);
    if (!user) return { ok: true };
    await this.issueOtp(user.id, dto.identifier, dto.purpose);
    return { ok: true };
  }

  async forgotPassword(dto: ForgotPasswordDto) {
    const user = await this.findUserByIdentifier(dto.identifier);
    if (user) await this.issueOtp(user.id, dto.identifier, 'reset');
    // Always return success to avoid account enumeration.
    return { ok: true };
  }

  async resetPassword(dto: ResetPasswordDto) {
    const reset = await this.prisma.passwordReset.findFirst({
      where: { expiresAt: { gt: new Date() }, usedAt: null },
      orderBy: { createdAt: 'desc' },
    });
    // Compare against all active resets (token is a hash).
    const valid = reset && (await bcrypt.compare(dto.token, reset.tokenHash));
    if (!valid || !reset) {
      throw new AppError({
        status: HttpStatus.BAD_REQUEST,
        code: ErrorCode.AUTH_INVALID_RESET_TOKEN,
        detail: 'Invalid or expired reset token.',
      });
    }

    await this.prisma.$transaction([
      this.prisma.user.update({
        where: { id: reset.userId },
        data: { passwordHash: await bcrypt.hash(dto.password, 10) },
      }),
      this.prisma.passwordReset.update({ where: { id: reset.id }, data: { usedAt: new Date() } }),
    ]);
    return { ok: true };
  }

  async refresh(dto: RefreshDto) {
    let payload: JwtPayload;
    try {
      payload = await this.jwt.verifyAsync<JwtPayload>(dto.refreshToken);
    } catch {
      throw new AppError({
        status: HttpStatus.UNAUTHORIZED,
        code: ErrorCode.UNAUTHORIZED,
        detail: 'Invalid or expired refresh token.',
      });
    }
    if (payload.type !== 'refresh') {
      throw new AppError({
        status: HttpStatus.UNAUTHORIZED,
        code: ErrorCode.UNAUTHORIZED,
        detail: 'Invalid token type.',
      });
    }

    const session = await this.prisma.userSession.findFirst({
      where: { userId: payload.sub, refreshTokenHash: this.hashToken(dto.refreshToken) },
    });
    if (!session) {
      throw new AppError({
        status: HttpStatus.UNAUTHORIZED,
        code: ErrorCode.UNAUTHORIZED,
        detail: 'Session no longer valid.',
      });
    }

    const user = await this.prisma.user.findUnique({ where: { id: payload.sub } });
    if (!user) {
      throw new AppError({
        status: HttpStatus.UNAUTHORIZED,
        code: ErrorCode.UNAUTHORIZED,
        detail: 'User not found.',
      });
    }

    const tokens = await this.issueTokens(user.id, user.role, session.id);
    await this.prisma.userSession.update({
      where: { id: session.id },
      data: { lastActiveAt: new Date() },
    });
    return { ...tokens, user: this.toPublicUser(user) };
  }

  async logout(userId: string) {
    await this.prisma.userSession.updateMany({
      where: { userId, isCurrent: true },
      data: { isCurrent: false, refreshTokenHash: null },
    });
    return { ok: true };
  }

  // --- Phase 3: account security ---

  async changePassword(userId: string, currentPassword: string, newPassword: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user || !user.passwordHash) throw this.invalidCredentials();
    const ok = await bcrypt.compare(currentPassword, user.passwordHash);
    if (!ok) {
      throw new AppError({
        status: HttpStatus.BAD_REQUEST,
        code: ErrorCode.INVALID_CURRENT_PASSWORD,
        detail: 'Current password is incorrect.',
      });
    }
    await this.prisma.user.update({
      where: { id: userId },
      data: { passwordHash: await bcrypt.hash(newPassword, 10) },
    });
    // Keep the current session; revoke everything else.
    await this.prisma.userSession.updateMany({
      where: { userId, isCurrent: false },
      data: { isCurrent: false, refreshTokenHash: null },
    });
    return { ok: true };
  }

  async enable2fa(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { twoFactorEnabled: true, email: true, phone: true },
    });
    if (!user) throw this.invalidCredentials();
    if (user.twoFactorEnabled) {
      throw new AppError({
        status: HttpStatus.CONFLICT,
        code: ErrorCode.TWO_FACTOR_ALREADY_ENABLED,
        detail: 'Two-factor authentication is already enabled.',
      });
    }
    await this.issueOtp(userId, user.email ?? user.phone ?? '', OtpPurpose.two_factor_enable);
    return { ok: true };
  }

  async verify2faEnable(userId: string, code: string) {
    await this.verifyOtpCode(userId, OtpPurpose.two_factor_enable, code);
    await this.prisma.user.update({ where: { id: userId }, data: { twoFactorEnabled: true } });
    return { ok: true, twoFactorEnabled: true };
  }

  async disable2fa(userId: string, currentPassword: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user || !user.passwordHash) throw this.invalidCredentials();
    if (!user.twoFactorEnabled) {
      throw new AppError({
        status: HttpStatus.CONFLICT,
        code: ErrorCode.TWO_FACTOR_NOT_ENABLED,
        detail: 'Two-factor authentication is not enabled.',
      });
    }
    const ok = await bcrypt.compare(currentPassword, user.passwordHash);
    if (!ok) {
      throw new AppError({
        status: HttpStatus.BAD_REQUEST,
        code: ErrorCode.INVALID_CURRENT_PASSWORD,
        detail: 'Current password is incorrect.',
      });
    }
    await this.prisma.user.update({ where: { id: userId }, data: { twoFactorEnabled: false } });
    return { ok: true, twoFactorEnabled: false };
  }

  async listSessions(userId: string) {
    const sessions = await this.prisma.userSession.findMany({
      where: { userId, isCurrent: true },
      orderBy: { lastActiveAt: 'desc' },
    });
    return sessions.map((s) => ({
      id: s.id,
      deviceType: s.deviceType,
      os: s.os,
      browser: s.browser,
      lastActiveAt: s.lastActiveAt.toISOString(),
      createdAt: s.createdAt.toISOString(),
      isCurrent: true,
    }));
  }

  async revokeSession(userId: string, sessionId: string) {
    const session = await this.prisma.userSession.findFirst({ where: { id: sessionId, userId } });
    if (!session) {
      throw new AppError({ status: HttpStatus.NOT_FOUND, code: ErrorCode.SESSION_NOT_FOUND, detail: 'Session not found.' });
    }
    await this.prisma.userSession.update({
      where: { id: sessionId },
      data: { isCurrent: false, refreshTokenHash: null },
    });
    return { ok: true };
  }

  async revokeOtherSessions(userId: string) {
    const result = await this.prisma.userSession.updateMany({
      where: { userId, isCurrent: false },
      data: { isCurrent: false, refreshTokenHash: null },
    });
    return { ok: true, revoked: result.count };
  }

  // --- helpers ---

  private async issueOtp(userId: string, destination: string, purpose: OtpPurpose) {
    // Dev/testing override: use a fixed code when OTP_DEV_CODE is set (e.g. 123456).
    const fixedCode = this.config.get<string>('OTP_DEV_CODE');
    const code = fixedCode ? String(fixedCode) : String(randomInt(0, 1_000_000)).padStart(6, '0');
    await this.prisma.otpCode.deleteMany({ where: { userId, purpose } });
    await this.prisma.otpCode.create({
      data: {
        userId,
        purpose,
        hash: await bcrypt.hash(code, 10),
        expiresAt: new Date(Date.now() + OTP_TTL_MS),
      },
    });
    await this.otpProvider.send(destination, code, purpose);
  }

  /** Shared OTP verification used by 2FA flows (throws on failure). */
  private async verifyOtpCode(userId: string, purpose: OtpPurpose, code: string) {
    const record = await this.prisma.otpCode.findFirst({
      where: { userId, purpose, expiresAt: { gt: new Date() } },
      orderBy: { createdAt: 'desc' },
    });
    if (!record) {
      throw new AppError({
        status: HttpStatus.BAD_REQUEST,
        code: ErrorCode.AUTH_OTP_EXPIRED,
        detail: 'Code has expired. Request a new one.',
      });
    }
    if (record.attempts >= MAX_OTP_ATTEMPTS) {
      throw new AppError({
        status: HttpStatus.BAD_REQUEST,
        code: ErrorCode.AUTH_INVALID_OTP,
        detail: 'Too many attempts. Request a new code.',
      });
    }
    const match = await bcrypt.compare(code, record.hash);
    if (!match) {
      await this.prisma.otpCode.update({ where: { id: record.id }, data: { attempts: { increment: 1 } } });
      throw new AppError({
        status: HttpStatus.BAD_REQUEST,
        code: ErrorCode.TWO_FACTOR_INVALID,
        detail: 'Invalid verification code.',
      });
    }
    await this.prisma.otpCode.deleteMany({ where: { userId, purpose } });
  }

  private async issueTokens(
    userId: string,
    role: UserRole,
    sessionId?: string,
    device?: { deviceType?: string; os?: string; browser?: string; ipHash?: string },
  ): Promise<TokenPair> {
    const accessPayload: JwtPayload = { sub: userId, role, type: 'access', sessionId };
    const refreshPayload: JwtPayload = { sub: userId, role, type: 'refresh', sessionId };

    const accessToken = await this.jwt.signAsync(accessPayload, {
      expiresIn: this.config.get<string>('JWT_ACCESS_TTL', '900s'),
    });
    const refreshToken = await this.jwt.signAsync(refreshPayload, {
      expiresIn: this.config.get<string>('JWT_REFRESH_TTL', '7d'),
    });

    if (sessionId) {
      // Rotation of an existing session — keep device metadata.
      await this.prisma.userSession.update({
        where: { id: sessionId },
        data: { refreshTokenHash: this.hashToken(refreshToken), isCurrent: true },
      });
    } else {
      await this.prisma.userSession.create({
        data: {
          userId,
          refreshTokenHash: this.hashToken(refreshToken),
          isCurrent: true,
          deviceType: device?.deviceType,
          os: device?.os,
          browser: device?.browser,
          ipHash: device?.ipHash,
        },
      });
    }

    return { accessToken, refreshToken };
  }

  private hashToken(token: string): string {
    return createHash('sha256').update(token).digest('hex');
  }

  private findUserByIdentifier(identifier: string) {
    const isEmail = identifier.includes('@');
    return this.prisma.user.findUnique({
      where: isEmail ? { email: identifier } : { phone: identifier },
    });
  }

  private async uniqueHandle(seed: string): Promise<string> {
    const base = seed.replace(/[^a-zA-Z0-9_]/g, '').toLowerCase().slice(0, 20) || 'creator';
    const candidate = `${base}${randomInt(0, 10000)}`;
    const exists = await this.prisma.creatorProfile.findUnique({ where: { handle: candidate } });
    return exists ? this.uniqueHandle(seed) : candidate;
  }

  private maskEmail(email: string): string {
    const [name, domain] = email.split('@');
    if (!domain) return 'your registered contact';
    return `${name![0]}${'*'.repeat(Math.max(name!.length - 1, 1))}@${domain}`;
  }

  private invalidCredentials(): AppError {
    return new AppError({
      status: HttpStatus.UNAUTHORIZED,
      code: ErrorCode.AUTH_INVALID_CREDENTIALS,
      detail: 'Invalid email/phone or password.',
    });
  }

  private toPublicUser(user: {
    id: string;
    email: string | null;
    phone: string | null;
    role: UserRole;
    status: string;
    avatarUrl: string | null;
    createdAt: Date;
  }) {
    return {
      id: user.id,
      email: user.email,
      phone: user.phone,
      role: user.role,
      status: user.status,
      avatarUrl: user.avatarUrl,
      createdAt: user.createdAt.toISOString(),
    };
  }
}
