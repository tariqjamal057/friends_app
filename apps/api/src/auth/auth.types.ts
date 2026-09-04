import type { UserRole } from '@friend-live/contracts';

export interface JwtPayload {
  sub: string;
  role: UserRole;
  type: 'access' | 'refresh' | '2fa';
  sessionId?: string;
}

export interface AuthUser {
  id: string;
  role: UserRole;
}
