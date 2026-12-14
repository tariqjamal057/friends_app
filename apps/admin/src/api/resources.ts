import type {
  AdminCategoryRow,
  AdminPayoutRow,
  AdminReportView,
  AdminTransactionRow,
  AdminUserDetail,
  AdminUserRow,
  AnalyticsSummary,
  AuditLogDto,
  FeatureFlagDto,
  HomeSectionConfig,
  HomeSectionType,
  ModerationActionDto,
  Page,
  PayoutStatus,
  PublicUser,
  SupportTicketDto,
  SupportTicketDetailDto,
  SupportMessageDto,
  TicketPriority,
  TicketStatus,
  TokenPackage,
  UserRole,
  UserStatus,
  VerificationRequestRow,
} from '@friend-live/contracts';
import { api, tokenStore } from './client';

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
  user: PublicUser;
}

export interface LoginOtpRequired {
  userId: string;
  requiresOtp: true;
  sentTo?: string;
}

export const authApi = {
  async login(identifier: string, password: string): Promise<AuthTokens | LoginOtpRequired> {
    const res = await api.post<AuthTokens & Partial<LoginOtpRequired>>('/auth/login', { identifier, password });
    if (res.requiresOtp) {
      return { userId: res.userId!, requiresOtp: true, sentTo: res.sentTo };
    }
    tokenStore.set(res.accessToken, res.refreshToken);
    return res;
  },
  async verifyOtp(input: { identifier: string; otp: string; purpose: 'register' | 'login' | 'reset' }): Promise<AuthTokens> {
    const res = await api.post<AuthTokens>('/auth/verify-otp', input);
    tokenStore.set(res.accessToken, res.refreshToken);
    return res;
  },
  async resendOtp(input: { identifier: string; purpose: 'register' | 'login' | 'reset' }) {
    return api.post<{ ok: boolean }>('/auth/resend-otp', input);
  },
  async me(): Promise<PublicUser> {
    return api.get('/users/me');
  },
  async adminMe(): Promise<{ id: string; role: string }> {
    return api.get('/admin/me');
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
};

export interface AdminLiveStreamRow {
  id: string;
  title: string;
  type: string;
  status: string;
  viewers: number;
  priceTokens: number;
  startedAt: string | null;
  category: string | null;
  creator: { id: string; handle: string | null; displayName: string | null };
}

export interface AdminGiftOption {
  id: string;
  name: string;
  iconUrl?: string | null;
  tokenPrice: number;
  active: boolean;
  sortOrder: number;
}

export const adminApi = {
  // Users
  users: (params: { query?: string; role?: string; status?: string; cursor?: string } = {}) =>
    api.get<Page<AdminUserRow>>('/admin/users', params as Record<string, string>),
  user: (id: string) => api.get<AdminUserDetail>(`/admin/users/${id}`),
  updateUser: (id: string, input: { status?: UserStatus; role?: UserRole }) =>
    api.patch<AdminUserRow>(`/admin/users/${id}`, input),

  // Verification
  verification: (status?: string) => api.get<VerificationRequestRow[]>('/admin/verification', status ? { status } : undefined),
  verificationDetail: (userId: string) =>
    api.get<{
      id: string;
      email?: string | null;
      phone?: string | null;
      role: string;
      status: string;
      emailVerified: boolean;
      createdAt: string;
      lastLoginAt?: string | null;
      profile: {
        handle: string;
        displayName: string;
        bio?: string | null;
        avatarUrl?: string | null;
        bannerUrl?: string | null;
        languages: string[];
        birthDate?: string | null;
        age?: number | null;
        interestedIn: string[];
        bodyType?: string | null;
        ethnicity?: string | null;
        specifics: string[];
        hairColor?: string | null;
        eyeColor?: string | null;
        subculture?: string | null;
        socialLinks: Array<{ platform: string; url: string }>;
        idDocumentUrl?: string | null;
        idDocumentUploadedAt?: string | null;
        selfieUrl?: string | null;
        verificationStatus: string;
        onboardingCompleted: boolean;
      };
      rates?: {
        privateRatePerMinTokens: number;
        exclusivePrivateRatePerMinTokens: number;
        spyingRatePerMinTokens: number;
        groupShowRatePerMinTokens: number;
        ticketShowPriceTokens: number;
      } | null;
      followerCount: number;
    }>(`/admin/verification/${userId}`),
  decideVerification: (userId: string, decision: 'approve' | 'reject', note?: string) =>
    api.post<{ ok: boolean; verificationStatus: string }>(`/admin/verification/${userId}`, { decision, note }),

  // Reports / moderation
  reports: (status?: string, cursor?: string) =>
    api.get<{ items: AdminReportView[]; nextCursor: string | null }>('/admin/reports', {
      ...(status ? { status } : {}),
      ...(cursor ? { cursor } : {}),
    }),
  actionReport: (
    id: string,
    input: { action: 'warn' | 'mute' | 'ban' | 'block' | 'suspend'; durationSec?: number; reason: string },
  ) => api.post<{ report: AdminReportView; action: ModerationActionDto }>(`/admin/reports/${id}/action`, input),
  dismissReport: (id: string, resolution: string) =>
    api.post<AdminReportView>(`/admin/reports/${id}/dismiss`, { resolution }),

  // Live monitor
  liveStreams: () => api.get<AdminLiveStreamRow[]>('/admin/streams'),
  stopStream: (id: string, reason?: string) => api.post<{ ok: boolean }>(`/admin/streams/${id}/stop`, { reason }),

  // Analytics
  analytics: () => api.get<AnalyticsSummary>('/admin/analytics'),

  // Finance
  transactions: (cursor?: string) => api.get<Page<AdminTransactionRow>>('/admin/transactions', cursor ? { cursor } : undefined),
  payouts: () => api.get<AdminPayoutRow[]>('/admin/payouts'),
  createPayout: (input: { creatorId: string; amountInr: number; tokens?: number; period: string; notes?: string }) =>
    api.post<AdminPayoutRow>('/admin/payouts', input),
  updatePayout: (id: string, input: { status: PayoutStatus; reference?: string; notes?: string }) =>
    api.patch<AdminPayoutRow>(`/admin/payouts/${id}`, input),

  // Packages & categories
  packages: () => api.get<TokenPackage[]>('/admin/packages'),
  createPackage: (input: { name: string; tokens: number; bonusTokens?: number; priceInr: number; popular?: boolean }) =>
    api.post<TokenPackage>('/admin/packages', input),
  updatePackage: (id: string, input: Partial<{ name: string; tokens: number; bonusTokens: number; priceInr: number; popular: boolean; active: boolean; sortOrder: number }>) =>
    api.patch<TokenPackage>(`/admin/packages/${id}`, input),
  // Platform tip stickers (GiftCatalog; creators pick from these).
  gifts: () => api.get<AdminGiftOption[]>('/admin/gifts'),
  createGift: (input: { name: string; iconUrl?: string; tokenPrice: number; active?: boolean; sortOrder?: number }) =>
    api.post<AdminGiftOption>('/admin/gifts', input),
  updateGift: (id: string, input: Partial<{ name: string; iconUrl: string; tokenPrice: number; active: boolean; sortOrder: number }>) =>
    api.patch<AdminGiftOption>(`/admin/gifts/${id}`, input),
  deleteGift: (id: string) => api.delete<{ ok: boolean }>(`/admin/gifts/${id}`),
  categories: () => api.get<AdminCategoryRow[]>('/admin/categories'),
  createCategory: (input: { name: string; icon?: string; accentColor?: string }) =>
    api.post<AdminCategoryRow>('/admin/categories', input),
  updateCategory: (id: string, input: Partial<{ name: string; icon: string; accentColor: string; sortOrder: number; active: boolean }>) =>
    api.patch<AdminCategoryRow>(`/admin/categories/${id}`, input),
  createSubcategory: (categoryId: string, input: { name: string; slug?: string }) =>
    api.post(`/admin/categories/${categoryId}/subcategories`, input),
  updateSubcategory: (id: string, input: Partial<{ name: string; active: boolean; sortOrder: number }>) =>
    api.patch(`/admin/subcategories/${id}`, input),
  deleteSubcategory: (id: string) => api.delete<{ ok: boolean }>(`/admin/subcategories/${id}`),

  // Home sections (dynamic homepage layout)
  homeSections: () => api.get<HomeSectionConfig[]>('/admin/sections'),
  createHomeSection: (input: {
    title: string;
    type: HomeSectionType;
    categoryId?: string;
    subcategoryId?: string;
    creatorIds?: string[];
    take?: number;
    active?: boolean;
  }) => api.post<HomeSectionConfig>('/admin/sections', input),
  updateHomeSection: (
    id: string,
    input: Partial<{
      title: string;
      type: HomeSectionType;
      categoryId?: string | null;
      subcategoryId?: string | null;
      creatorIds: string[];
      take: number;
      active: boolean;
    }>,
  ) => api.patch<HomeSectionConfig>(`/admin/sections/${id}`, input),
  deleteHomeSection: (id: string) => api.delete<{ ok: boolean }>(`/admin/sections/${id}`),
  reorderHomeSections: (orderedIds: string[]) =>
    api.post<{ ok: boolean }>('/admin/sections/reorder', { orderedIds }),

  // Tickets
  tickets: (status?: string, cursor?: string) =>
    api.get<{ items: SupportTicketDto[]; nextCursor: string | null }>('/admin/tickets', {
      ...(status ? { status } : {}),
      ...(cursor ? { cursor } : {}),
    }),
  ticket: (id: string) => api.get<SupportTicketDetailDto & { userName?: string | null }>(`/support/tickets/${id}`),
  replyTicket: (id: string, message: string) => api.post<SupportMessageDto>(`/support/tickets/${id}/messages`, { message }),
  updateTicket: (id: string, input: { status?: TicketStatus; priority?: TicketPriority }) =>
    api.patch<SupportTicketDto>(`/admin/tickets/${id}`, input),

  // Flags & audit
  flags: () => api.get<FeatureFlagDto[]>('/admin/flags'),
  updateFlag: (key: string, input: { enabled?: boolean; roles?: string[]; description?: string }) =>
    api.put<FeatureFlagDto>(`/admin/flags/${key}`, input),
  auditLogs: (params: { actorId?: string; entityType?: string; cursor?: string } = {}) =>
    api.get<{ items: AuditLogDto[]; nextCursor: string | null }>('/admin/audit-logs', params as Record<string, string>),
};
