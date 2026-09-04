import { IsEmail, IsIn, IsOptional, IsString, MinLength } from 'class-validator';

export class RegisterDto {
  @IsOptional()
  @IsEmail()
  email?: string;

  @IsOptional()
  @IsString()
  phone?: string;

  @IsString()
  @MinLength(8)
  password: string;

  @IsIn(['viewer', 'creator'])
  role: 'viewer' | 'creator';
}

export class LoginDto {
  @IsString()
  identifier: string;

  @IsString()
  password: string;
}

export class VerifyOtpDto {
  @IsString()
  identifier: string;

  @IsString()
  otp: string;

  @IsIn(['register', 'login', 'reset'])
  purpose: 'register' | 'login' | 'reset';
}

export class ResendOtpDto {
  @IsString()
  identifier: string;

  @IsIn(['register', 'login', 'reset'])
  purpose: 'register' | 'login' | 'reset';
}

export class ForgotPasswordDto {
  @IsString()
  identifier: string;
}

export class ResetPasswordDto {
  @IsString()
  token: string;

  @IsString()
  @MinLength(8)
  password: string;
}

export class RefreshDto {
  @IsString()
  refreshToken: string;
}

// --- Phase 3 ---

export class ChangePasswordDto {
  @IsString()
  currentPassword: string;

  @IsString()
  @MinLength(8)
  newPassword: string;
}

export class TwoFactorVerifyDto {
  @IsString()
  code: string;
}

export class TwoFactorDisableDto {
  @IsString()
  currentPassword: string;
}

export class TwoFactorChallengeDto {
  @IsString()
  challengeToken: string;

  @IsString()
  code: string;
}
