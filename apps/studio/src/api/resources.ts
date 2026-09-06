import type {
  MembershipPlan,
  Notification,
  PrivateSession,
  PublicUser,
  Room,
  ScheduledStreamDto,
  VerificationStatus,
} from '@friend-live/contracts';
import { api, tokenStore } from './client';

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
  user: PublicUser;
}

export const authApi = {
  async login(identifier: string, password: string): Promise<AuthTokens> {
    const res = await api.post<AuthTokens>('/auth/login', { identifier, password });
    tokenStore.set(res.accessToken, res.refreshToken);
    return res;
  },
  async me(): Promise<PublicUser> {
    return api.get('/users/me');
  },
  async logout() {
    try {
      await api.post('/auth/logout');
    } finally {
      tokenStore.clear();
    }
  },
};

export interface StudioOverview {
  displayName: string;
  handle: string;
  verificationStatus: string;
  presence: string;
  followerCount: number;
  liveRoom: { id: string; title: string; status?: string; currentParticipants: number } | null;
}

export interface CreatorRates {
  creatorId: string;
  voiceRatePerMinTokens: number;
  videoRatePerMinTokens: number;
  groupRoomPriceTokens: number;
  giftsEnabled: boolean;
  scheduleLeadMinutes: number;
}

export interface SessionRequest {
  id: string;
  type: 'voice' | 'video';
  status: string;
  ratePerMinTokens: number;
  createdAt: string;
  viewer: PublicUser;
}

export interface EarningsBreakdown {
  gifts: number;
  sessions: number;
  memberships: number;
  groupRooms: number;
  total: number;
}

export const studioApi = {
  overview: () => api.get<StudioOverview>('/studio/overview'),
  streams: () => api.get<Room[]>('/studio/streams'),
  profile: () => api.get<Record<string, unknown>>('/studio/profile'),
  createStream: (input: { title: string; description?: string; categoryId?: string; language?: string; type?: string; priceTokens?: number }) =>
    api.post<Room>('/streams', input),
  endStream: (id: string) => api.delete<Room>(`/streams/${id}`),

  rates: () => api.get<CreatorRates>('/studio/rates'),
  updateRates: (input: Partial<Omit<CreatorRates, 'creatorId'>>) => api.put<CreatorRates>('/studio/rates', input),
  sessionRequests: () => api.get<SessionRequest[]>('/studio/session-requests'),
  getSession: (id: string) => api.get<PrivateSession>(`/sessions/${id}`),
  acceptSession: (id: string) => api.post<PrivateSession>(`/sessions/${id}/accept`),
  declineSession: (id: string) => api.post<PrivateSession>(`/sessions/${id}/decline`),
  endSession: (id: string) => api.post<PrivateSession>(`/sessions/${id}/end`),
  earnings: () => api.get<EarningsBreakdown>('/studio/earnings'),
  plans: () => api.get<MembershipPlan[]>('/studio/plans'),
  createPlan: (input: { name: string; priceTokens: number; period: 'monthly' | 'one_time'; benefits?: string[] }) =>
    api.post<MembershipPlan>('/studio/plans', input),
  updatePlan: (id: string, input: Partial<{ name: string; priceTokens: number; period: 'monthly' | 'one_time'; benefits: string[]; active: boolean }>) =>
    api.patch<MembershipPlan>(`/studio/plans/${id}`, input),

  listGroups: (roomId: string) => api.get<Room[]>(`/streams/${roomId}/groups`),
  createGroup: (roomId: string, input: { priceTokens: number; schedule?: boolean; leadMinutes?: number }) =>
    api.post<Room>(`/streams/${roomId}/group`, input),
  cancelGroup: (roomId: string, groupId: string) => api.delete<Room>(`/streams/${roomId}/group/${groupId}`),

  // --- Phase 3 ---
  schedule: () => api.get<ScheduledStreamDto[]>('/studio/schedule'),
  createSchedule: (input: { title: string; description?: string; scheduledAt: string }) =>
    api.post<ScheduledStreamDto>('/studio/schedule', input),
  updateSchedule: (
    id: string,
    input: Partial<{ title: string; description: string; scheduledAt: string; status: 'scheduled' | 'cancelled' | 'completed' }>,
  ) => api.patch<ScheduledStreamDto>(`/studio/schedule/${id}`, input),

  moderationFilters: () => api.get<{ wordFilters: string[] }>('/studio/moderation/filters'),
  updateModerationFilters: (wordFilters: string[]) =>
    api.put<{ wordFilters: string[] }>('/studio/moderation/filters', { wordFilters }),

  creatorStatus: () =>
    api.get<{
      verificationStatus: VerificationStatus;
      handle: string;
      displayName: string;
      bio?: string | null;
      categories: string[];
      subcategories: string[];
      languages: string[];
      country?: string | null;
      ageGroup?: string | null;
      ethnicity?: string | null;
      bodyType?: string | null;
      hairColor?: string | null;
      privateShows: boolean;
      popular: boolean;
    }>('/studio/creator/status'),
  updateProfile: (input: {
    displayName?: string;
    bio?: string;
    categories?: string[];
    subcategories?: string[];
    languages?: string[];
    country?: string;
    ageGroup?: string;
    ethnicity?: string;
    bodyType?: string;
    hairColor?: string;
    privateShows?: boolean;
  }) => api.put('/studio/profile', input),
  applyVerification: (documentUrl?: string) =>
    api.post<{ ok: boolean }>('/studio/creator/apply', documentUrl ? { documentUrl } : {}),
};

export const notificationsApi = {
  list: () => api.get<Notification[]>('/notifications'),
  read: (id: string) => api.patch<Notification>(`/notifications/${id}/read`),
  readAll: () => api.post<{ ok: boolean }>('/notifications/read-all'),
};
