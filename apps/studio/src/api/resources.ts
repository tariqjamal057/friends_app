import type {
  ChatRequest,
  CreateFeedPostInput,
  CreatorEarnings,
  FeedPage,
  FeedPost,
  GiftCatalogItem,
  Message,
  MembershipPlan,
  Notification,
  PrivateSession,
  PublicUser,
  ReferralLink,
  ReferralPage,
  ReferralSummary,
  Room,
  ScheduledCall,
  ScheduledStreamDto,
  ShowSettings,
  StudioBot,
  UpdateShowSettingsInput,
  VerificationStatus,
  CreatorVideo,
  CreatorPhoto,
  CreatorAlbum,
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
  async register(input: Record<string, unknown>): Promise<{ userId: string }> {
    return api.post<{ userId: string }>('/auth/register', input);
  },
  async me(): Promise<PublicUser> {
    return api.get('/users/me');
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

// --- Model onboarding wizard ---

export interface OnboardingDraft {
  userId?: string;
  displayName: string;
  bio?: string | null;
  avatarUrl?: string | null;
  bannerUrl?: string | null;
  languages: string[];
  birthDate?: string | null;
  interestedIn: string[];
  bodyType?: string | null;
  ethnicity?: string | null;
  specifics: string[];
  hairColor?: string | null;
  eyeColor?: string | null;
  subculture?: string | null;
  socialLinks: Array<{ platform: string; url: string }>;
  idDocumentUrl?: string | null;
  selfieUrl?: string | null;
  onboardingCompleted: boolean;
  verificationStatus: string;
  rates: {
    privateRatePerMinTokens: number;
    exclusivePrivateRatePerMinTokens: number;
    spyingRatePerMinTokens: number;
    groupShowRatePerMinTokens: number;
    ticketShowPriceTokens: number;
  };
}

export interface OnboardingProfileInput {
  displayName?: string;
  bio?: string;
  languages?: string[];
  birthDate?: string;
  interestedIn?: string[];
  bodyType?: string;
  ethnicity?: string;
  specifics?: string[];
  hairColor?: string;
  eyeColor?: string;
  subculture?: string;
  socialLinks?: Array<{ platform: string; url: string }>;
  avatarUrl?: string;
  bannerUrl?: string;
}

export interface OnboardingRatesInput {
  privateRatePerMinTokens?: number;
  exclusivePrivateRatePerMinTokens?: number;
  spyingRatePerMinTokens?: number;
  groupShowRatePerMinTokens?: number;
  ticketShowPriceTokens?: number;
}

export const onboardingApi = {
  draft: () => api.get<OnboardingDraft>('/studio/onboarding'),
  saveProfile: (input: OnboardingProfileInput) => api.put('/studio/profile', input),
  saveRates: (input: OnboardingRatesInput) => api.put('/studio/rates', input),
  submit: (input: { documentUrl?: string; selfieUrl?: string } = {}) =>
    api.post<{ ok: boolean }>('/studio/onboarding/submit', input),
};

export interface StudioOverview {
  displayName: string;
  handle: string;
  verificationStatus: string;
  presence: string;
  isAvailable: boolean;
  followerCount: number;
  /** Creator earnings since midnight — drives the deck's tokens chip. */
  tokensToday: number;
  newFollowersToday: number;
  /** Pending private chat + 1:1 video-call requests. */
  pendingRequests: number;
  liveRoom: {
    id: string;
    title: string;
    status?: string;
    startedAt?: string | null;
    currentParticipants: number;
  } | null;
}

export interface CreatorRates {
  creatorId: string;
  voiceRatePerMinTokens: number;
  videoRatePerMinTokens: number;
  privateRatePerMinTokens: number;
  exclusivePrivateRatePerMinTokens: number;
  spyingRatePerMinTokens: number;
  groupShowRatePerMinTokens: number;
  ticketShowPriceTokens: number;
  groupRoomPriceTokens: number;
  giftsEnabled: boolean;
  customTipAmounts: Array<{ amountTokens: number; label?: string; iconUrl?: string | null }>;
  /** Creator-selected admin sticker ids; null = all platform stickers enabled. */
  enabledGiftIds: string[] | null;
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

export const studioApi = {
  overview: () => api.get<StudioOverview>('/studio/overview'),
  setAvailability: (isAvailable: boolean) => api.put<{ isAvailable: boolean }>('/studio/availability', { isAvailable }),
  streams: () => api.get<Room[]>('/studio/streams'),
  profile: () => api.get<Record<string, unknown>>('/studio/profile'),
  createStream: (input: { title?: string; description?: string; categoryId?: string; language?: string; type?: string; priceTokens?: number } = {}) =>
    api.post<Room>('/streams', input),
  room: (id: string) => api.get<Room>(`/streams/${id}`),
  endStream: (id: string) => api.delete<Room>(`/streams/${id}`),
  calls: () => api.get<ScheduledCall[]>('/calls/mine'),
  createCall: (input: {
    mode: 'one_to_one' | 'group';
    kind: 'voice' | 'video';
    title: string;
    pricePerMinTokens?: number;
    entryTokens?: number;
    durationMin?: number;
    maxSeats?: number;
    scheduledAt: string;
  }) => api.post<ScheduledCall>('/calls', input),
  updateCall: (id: string, input: { title?: string; scheduledAt?: string; durationMin?: number; cancel?: boolean }) =>
    api.patch<ScheduledCall>(`/calls/${id}`, input),
  startCall: (id: string) => api.post<ScheduledCall>(`/calls/${id}/start`),
  endCall: (id: string) => api.post<ScheduledCall>(`/calls/${id}/end`),

  rates: () => api.get<CreatorRates>('/studio/rates'),
  updateRates: (input: Partial<Omit<CreatorRates, 'creatorId'>>) => api.put<CreatorRates>('/studio/rates', input),
  showSettings: () => api.get<ShowSettings>('/studio/show-settings'),
  updateShowSettings: (input: UpdateShowSettingsInput) =>
    api.put<ShowSettings>('/studio/show-settings', input),
  sessionRequests: () => api.get<SessionRequest[]>('/studio/session-requests'),
  getSession: (id: string) => api.get<PrivateSession>(`/sessions/${id}`),
  acceptSession: (id: string) => api.post<PrivateSession>(`/sessions/${id}/accept`),
  declineSession: (id: string) => api.post<PrivateSession>(`/sessions/${id}/decline`),
  endSession: (id: string) => api.post<PrivateSession>(`/sessions/${id}/end`),
  earnings: () => api.get<CreatorEarnings>('/studio/earnings'),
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
      avatarUrl?: string | null;
      bannerUrl?: string | null;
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
    avatarUrl?: string;
    bannerUrl?: string;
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

export interface ConversationSummary {
  id: string;
  lastMessageAt: string | null;
  peer: { id: string; email: string; avatarUrl: string | null } | null;
  lastMessage: { content: string; createdAt: string; senderId: string } | null;
}

export const giftsApi = {
  /** Platform stickers (admin-defined standard tip options). */
  catalog: () => api.get<GiftCatalogItem[]>('/gifts/catalog'),
};

export const chatRequestsApi = {  pending: () => api.get<ChatRequest[]>('/chat-requests/pending'),
  accept: (id: string) =>
    api.post<{ id: string; status: string; conversationId?: string | null }>(
      `/chat-requests/${id}/accept`,
      {},
    ),
  decline: (id: string) =>
    api.post<{ id: string; status: string; conversationId?: string | null }>(
      `/chat-requests/${id}/decline`,
      {},
    ),
};

export const messagesApi = {
  messages: (conversationId: string) =>
    api.get<{ items: Message[] }>(`/conversations/${conversationId}/messages`),
  send: (conversationId: string, content: string) =>
    api.post<Message>(`/conversations/${conversationId}/messages`, { content, kind: 'text' }),
};

// --- Profile media (creator videos / photos) ---

export const studioContentApi = {
  videos: (creatorId: string) => api.get<CreatorVideo[]>(`/creators/${creatorId}/videos`),
  photos: (creatorId: string) => api.get<CreatorPhoto[]>(`/creators/${creatorId}/photos`),
  albums: (creatorId: string) => api.get<CreatorAlbum[]>(`/creators/${creatorId}/albums`),
  addVideo: (input: { title: string; url: string; thumbnailUrl?: string; durationSec?: number; visibility?: string }) =>
    api.post<CreatorVideo>('/studio/content/video', input),
  addPhoto: (input: { url: string; albumId?: string; visibility?: string }) =>
    api.post<CreatorPhoto>('/studio/content/photo', input),
  addAlbum: (input: { name: string; visibility?: string }) =>
    api.post<CreatorAlbum>('/studio/content/album', input),
  deleteVideo: (id: string) => api.delete<{ ok: boolean }>(`/studio/content/video/${id}`),
  deletePhoto: (id: string) => api.delete<{ ok: boolean }>(`/studio/content/photo/${id}`),
};

// --- Studio extensions (bots) ---

export const studioBotsApi = {
  list: () => api.get<StudioBot[]>('/studio/bots'),
  setEnabled: (key: string, enabled: boolean) =>
    api.put<{ key: string; enabled: boolean }>(`/studio/bots/${key}/enabled`, { enabled }),
  setRules: (key: string, rules: { audiences: string[]; message: string }[]) =>
    api.put<{ key: string; count: number }>(`/studio/bots/${key}/rules`, { rules }),
};

// --- Referral program ---

export const referralApi = {
  link: () => api.get<ReferralLink>('/studio/referral/link'),
  summary: () => api.get<ReferralSummary>('/studio/referral/summary'),
  tiers: () => api.get<{ tiers: ReferralSummary['tier'][] }>('/studio/referral/tiers'),
  list: (page = 1, size = 20) =>
    api.get<ReferralPage>(`/studio/referral/referrals?page=${page}&size=${size}`),
};

// --- Creator feed ---

export const studioFeedApi = {
  posts: (params: { page?: number; size?: number; mediaType?: string; audience?: string } = {}) => {
    const q = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) if (v) q.set(k, String(v));
    return api.get<FeedPage>(`/studio/feed/posts${q.toString() ? `?${q}` : ''}`);
  },
  create: (input: CreateFeedPostInput) => api.post<FeedPost>('/studio/feed/posts', input),
  remove: (id: string) => api.delete<{ ok: boolean }>(`/studio/feed/posts/${id}`),
};
