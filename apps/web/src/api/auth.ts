import type { PublicUser, SelfProfile } from '@friend-live/contracts';
import { api, tokenStore } from './client';

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
  user: PublicUser;
}

export interface TwoFactorChallenge {
  twoFactorRequired: true;
  challengeToken: string;
}

/** Emailed OTP is required before tokens are issued. */
export interface LoginOtpRequired {
  userId: string;
  requiresOtp: true;
  sentTo?: string;
}

export interface RegisterInput {
  email?: string;
  phone?: string;
  password: string;
  role: 'viewer' | 'creator';
}

export interface LoginInput {
  identifier: string;
  password: string;
}

export const authApi = {
  async register(input: RegisterInput): Promise<{ userId: string }> {
    return api.post('/auth/register', input);
  },
  async login(input: LoginInput): Promise<AuthTokens | TwoFactorChallenge | LoginOtpRequired> {
    const res = await api.post<AuthTokens & Partial<TwoFactorChallenge> & Partial<LoginOtpRequired>>('/auth/login', input);
    if (res.twoFactorRequired) {
      return { twoFactorRequired: true, challengeToken: res.challengeToken! };
    }
    if (res.requiresOtp) {
      return { userId: res.userId!, requiresOtp: true, sentTo: res.sentTo };
    }
    tokenStore.set(res.accessToken, res.refreshToken);
    return res;
  },
  async challenge2fa(challengeToken: string, code: string): Promise<AuthTokens> {
    const res = await api.post<AuthTokens>('/auth/2fa/challenge', { challengeToken, code });
    tokenStore.set(res.accessToken, res.refreshToken);
    return res;
  },
  async verifyOtp(input: { identifier: string; otp: string; purpose: 'register' | 'login' | 'reset' }) {
    const res = await api.post<AuthTokens & { resetToken?: string }>('/auth/verify-otp', input);
    // register/login verifications issue session tokens; reset returns a token instead.
    if (res.accessToken && res.refreshToken) {
      tokenStore.set(res.accessToken, res.refreshToken);
    }
    return res;
  },
  async resendOtp(input: { identifier: string; purpose: 'register' | 'login' | 'reset' }) {
    return api.post('/auth/resend-otp', input);
  },
  async forgotPassword(input: { identifier: string }) {
    return api.post('/auth/forgot-password', input);
  },
  async resetPassword(input: { token: string; password: string }) {
    return api.post('/auth/reset-password', input);
  },
  async refresh(): Promise<AuthTokens> {
    const refresh = tokenStore.getRefresh();
    const res = await api.post<AuthTokens>('/auth/refresh', { refreshToken: refresh });
    tokenStore.set(res.accessToken, res.refreshToken);
    return res;
  },
  async logout() {
    try {
      await api.post('/auth/logout');
    } finally {
      tokenStore.clear();
    }
  },
  async me(): Promise<SelfProfile> {
    return api.get('/users/me');
  },
};
