import { IsEmail, IsIn, IsInt, IsOptional, IsString, Min, MinLength, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';

export class CreatorRegistrationDto {
  @IsOptional()
  @IsString()
  phone?: string;

  @IsOptional()
  @IsString()
  whatsapp?: string;

  @IsOptional()
  @IsInt()
  @Min(18, { message: 'Models must be at least 18 years old.' })
  age?: number;

  @IsOptional()
  @IsString()
  gender?: string;

  @IsOptional()
  @IsString()
  sexuality?: string;

  @IsOptional()
  @IsInt()
  @Min(30)
  weightKg?: number;

  @IsOptional()
  @IsString()
  bodyType?: string;

  @IsOptional()
  @IsString()
  displayName?: string;

  @IsOptional()
  @IsString()
  idDocumentUrl?: string;
}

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

  @IsOptional()
  @ValidateNested()
  @Type(() => CreatorRegistrationDto)
  creator?: CreatorRegistrationDto;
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
