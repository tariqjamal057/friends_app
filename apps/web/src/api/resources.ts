import type {
  Category,
  CategoryNode,
  CreatorProfile,
  HomeSectionFeed,
  Page,
  PublicUser,
  Room,
  RoomParticipant,
  SearchResult,
  TokenPackage,
  PaymentOrder,
  PaymentResult,
  PaymentConfig,
  WalletOverview,
  WalletSummary,
  WalletTransactionRow,
  CreatorEarnings,
  PayoutRequest,
  PayoutRequestInput,
  LedgerReason,
  TransactionFilter,
  GiftCatalogItem,
  CreatorTips,
  PrivateSession,
  Membership,
  MembershipPlan,
  Notification,
  ConversationSummary,
  GiftHistory,
  Message,
  SharedMediaItem,
  SessionRates,
  ReportDto,
  CreateReportRequest,
  BlockedUserRow,
  UserPreferences,
  UserPrivacy,
  SessionInfo,
  HelpCategoryDto,
  HelpArticleDto,
  HelpArticleSummaryDto,
  SupportTicketDetailDto,
  SupportTicketDto,
  SupportMessageDto,
  ScheduledCall,
  CreatorGoal,
  CreatorVideo,
  CreatorPhoto,
  CreatorAlbum,
} from '@friend-live/contracts';
import { api, tokenStore } from './client';

export const contentApi = {
  videos: (creatorId: string) => api.get<CreatorVideo[]>(`/creators/${creatorId}/videos`),
  photos: (creatorId: string) => api.get<CreatorPhoto[]>(`/creators/${creatorId}/photos`),
  albums: (creatorId: string) => api.get<CreatorAlbum[]>(`/creators/${creatorId}/albums`),
  viewVideo: (videoId: string) => api.post<{ ok: boolean }>(`/creators/videos/${videoId}/view`),
};

/** Contributing to a creator's goal — works with no live room attached. */
export const goalApi = {
  support: (creatorId: string, amountTokens: number) =>
    api.post<{ goal: CreatorGoal }>(`/creators/${creatorId}/goal-support`, { amountTokens }),
};

export const callsApi = {
  forCreator: (creatorId: string) => api.get<ScheduledCall[]>(`/calls/creator/${creatorId}`),
  book: (callId: string) => api.post<{ id: string; status: string }>(`/calls/${callId}/book`),
  unbook: (callId: string) => api.post<{ ok: boolean }>(`/calls/${callId}/unbook`),
  join: (callId: string) => api.post<{ mode: string; kind: string; sessionId: string | null; roomId: string | null }>(`/calls/${callId}/join`),
};

export const usersApi = {
  me: () => api.get<PublicUser>('/users/me'),
  get: (id: string) => api.get<PublicUser>(`/users/${id}`),
  update: (input: Record<string, unknown>) => api.patch<PublicUser>('/users/me', input),
  followers: (id: string, cursor?: string) =>
    api.get<Page<PublicUser>>(`/users/${id}/followers`, { cursor }),
  following: (id: string, cursor?: string) =>
    api.get<Page<PublicUser>>(`/users/${id}/following`, { cursor }),
  follow: (id: string) => api.post<void>(`/users/${id}/follow`),
  unfollow: (id: string) => api.delete<void>(`/users/${id}/follow`),
  creatorByHandle: (handle: string) => api.get<CreatorProfile>(`/users/handle/${handle}`),
  sessionRates: (id: string) => api.get<SessionRates>(`/users/${id}/session-rates`),
};

export interface ChatRequestStatus {
  id: string;
  status: 'requested' | 'accepted' | 'declined';
  createdAt: string;
}

export const chatRequestsApi = {
  /** Ask the creator to chat privately. */
  request: (creatorId: string) =>
    api.post<ChatRequestStatus>('/chat-requests', { creatorId }),
  /** Latest private-chat request state for this creator pair. */
  status: (creatorId: string) => api.get<ChatRequestStatus | null>(`/chat-requests/mine`, { creatorId }),
};

export const categoriesApi = {
  list: () => api.get<Category[]>('/categories'),
  tree: () => api.get<CategoryNode[]>('/categories/tree'),
};

export interface UpcomingStream {
  id: string;
  title: string;
  description?: string | null;
  scheduledAt: string;
  creatorName?: string | null;
  creatorHandle?: string | null;
  avatarUrl?: string | null;
}

export interface DiscoverFeed {
  items: Room[];
  nextCursor: string | null;
  upcoming?: UpcomingStream[];
}

export interface DiscoverParams {
  cursor?: string;
  category?: string;
  subcategory?: string;
  sort?: string;
  language?: string;
  maxPrice?: number;
  live?: boolean;
  country?: string;
  ageGroup?: string;
  ethnicity?: string;
  bodyType?: string;
  hairColor?: string;
  privateShows?: boolean;
  popular?: boolean;
}

export const discoverApi = {
  feed: (params: DiscoverParams = {}) => api.get<DiscoverFeed>('/discover', { ...params }),
  search: (q: string, type?: string) =>
    api.get<SearchResult[]>('/search', { q, type }),
};

export interface CategoryGroup {
  category: {
    id: string;
    name: string;
    slug: string;
    icon?: string | null;
    accentColor?: string | null;
    sortOrder?: number;
  };
  items: Room[];
  nextCursor: string | null;
}

export const categoryFeedApi = {
  all: (take?: number) => api.get<{ groups: CategoryGroup[] }>('/category-feed', take ? { take } : undefined),
  page: (category: string, cursor?: string, take?: number) =>
    api.get<{ groups: CategoryGroup[] }>('/category-feed', { category, ...(cursor ? { cursor } : {}), ...(take ? { take } : {}) }),
};

export const streamsApi = {
  live: () => api.get<Room[]>('/streams/live'),
  get: (id: string) => api.get<Room>(`/streams/${id}`),
  join: (id: string) => api.post<RoomParticipant>(`/streams/${id}/join`),
  leave: (id: string) => api.post(`/streams/${id}/leave`),
  purchase: (id: string) => api.post<{ ok: boolean; purchased: boolean; balance: number }>(`/streams/${id}/purchase`),
  participants: (id: string) => api.get<RoomParticipant[]>(`/streams/${id}/participants`),
  groups: (id: string) => api.get<Room[]>(`/streams/${id}/groups`),
};

export const walletApi = {
  overview: () => api.get<WalletOverview>('/wallet'),
  summary: () => api.get<WalletSummary>('/wallet/summary'),
  earnings: () => api.get<CreatorEarnings>('/wallet/earnings'),
  transactions: (query: {
    cursor?: string;
    limit?: number;
    status?: TransactionFilter;
    reason?: LedgerReason;
    from?: string;
    to?: string;
  } = {}) => api.get<Page<WalletTransactionRow>>('/wallet/transactions', query),
  transaction: (id: string) => api.get<WalletTransactionRow>(`/wallet/transactions/${id}`),
  payouts: (cursor?: string) =>
    api.get<Page<PayoutRequest>>('/wallet/payouts', cursor ? { cursor } : undefined),
  requestPayout: (input: PayoutRequestInput) => api.post<PayoutRequest>('/wallet/payouts', input),
};

export const paymentsApi = {
  packages: () => api.get<TokenPackage[]>('/wallet/packages'),
  config: () => api.get<PaymentConfig>('/wallet/payments/config'),
  createOrder: (packageId: string) => api.post<PaymentOrder>('/wallet/orders', { packageId }),
  confirmOrder: (id: string, input: { razorpayOrderId: string; razorpayPaymentId: string; razorpaySignature?: string }) =>
    api.post<PaymentResult>(`/wallet/orders/${id}/confirm`, input),
};

export const giftsApi = {
  catalog: () => api.get<GiftCatalogItem[]>('/gifts/catalog'),
  /** Recent tips a creator has received — the public feed on their profile. */
  creatorTips: (creatorId: string) => api.get<CreatorTips>(`/creators/${creatorId}/tips`),
};

export const sessionsApi = {
  request: (creatorId: string, type: 'voice' | 'video') => api.post<PrivateSession>('/sessions', { creatorId, type }),
  list: () => api.get<PrivateSession[]>('/sessions'),
  get: (id: string) => api.get<PrivateSession>(`/sessions/${id}`),
  accept: (id: string) => api.post<PrivateSession>(`/sessions/${id}/accept`),
  decline: (id: string) => api.post<PrivateSession>(`/sessions/${id}/decline`),
  cancel: (id: string) => api.post<PrivateSession>(`/sessions/${id}/cancel`),
  end: (id: string) => api.post<PrivateSession>(`/sessions/${id}/end`),
  reconnect: (id: string) => api.post<{ ok: boolean; routerRtpCapabilities?: unknown }>(`/sessions/${id}/reconnect`),
};

export const membershipsApi = {
  list: () => api.get<Membership[]>('/memberships'),
  get: (id: string) => api.get<Membership>(`/memberships/${id}`),
  join: (planId: string) => api.post<Membership>('/memberships', { planId }),
  cancel: (id: string) => api.post<Membership>(`/memberships/${id}/cancel`),
  creatorPlans: (creatorId: string) => api.get<MembershipPlan[]>(`/creators/${creatorId}/plans`),
};

export interface SendMessageOptions {
  kind?: 'text' | 'emoji' | 'image';
  /** Required for `kind: 'image'`: the file returned by `uploadsApi.upload`. */
  attachment?: { url: string; mime?: string; width?: number; height?: number; size?: number };
}

export const conversationsApi = {
  list: () => api.get<ConversationSummary[]>('/conversations'),
  open: (creatorId: string) => api.post<{ id: string; type: string; roomId?: string | null }>('/conversations', { creatorId }),
  messages: (id: string, cursor?: string) => api.get<Page<Message>>(`/conversations/${id}/messages`, { cursor }),
  send: (id: string, content: string, options?: SendMessageOptions) =>
    api.post<Message>(`/conversations/${id}/messages`, { content, ...options }),
  read: (id: string) => api.patch<{ ok: boolean }>(`/conversations/${id}/read`),
  block: (id: string) => api.post<{ ok: boolean }>(`/conversations/${id}/block`),
  archive: (id: string) => api.delete<{ ok: boolean }>(`/conversations/${id}`),
  /** Images shared in this thread, newest first, for the context panel grid. */
  media: (id: string) => api.get<{ items: SharedMediaItem[] }>(`/conversations/${id}/media`),
  /** Gifts scoped to this conversation, plus the caller's running total. */
  gifts: (id: string) => api.get<GiftHistory>(`/conversations/${id}/gifts`),
};

export interface UploadResult {
  url: string;
  mime: string;
  size: number;
}

/**
 * Multipart upload to the shared media pipeline. The endpoint enforces the
 * image MIME allowlist and the 10 MB ceiling server-side, so the client only
 * has to surface the failure message.
 */
export async function uploadImage(file: File): Promise<UploadResult> {
  const form = new FormData();
  form.append('file', file);
  const res = await fetch(`${api.baseUrl}/uploads`, {
    method: 'POST',
    headers: tokenStore.getAccess() ? { Authorization: `Bearer ${tokenStore.getAccess()}` } : undefined,
    body: form,
  });
  const payload = (await res.json().catch(() => null)) as {
    data?: { url?: string; mime?: string; size?: number };
    error?: { detail?: string };
  } | null;
  if (!res.ok || !payload?.data?.url) {
    throw new Error(payload?.error?.detail ?? 'Upload failed');
  }
  return {
    url: payload.data.url,
    mime: payload.data.mime ?? file.type,
    size: payload.data.size ?? file.size,
  };
}

/**
 * Resolves an API-served upload path (`/uploads/...`) to an absolute URL.
 * Absolute URLs are returned untouched.
 */
export function resolveMediaUrl(url: string): string {
  if (/^https?:\/\//i.test(url)) return url;
  return `${api.baseUrl.replace(/\/api\/v1$/, '')}${url}`;
}

export const notificationsApi = {
  list: () => api.get<Notification[]>('/notifications'),
  read: (id: string) => api.patch<Notification>(`/notifications/${id}/read`),
  readAll: () => api.post<{ ok: boolean }>('/notifications/read-all'),
};

// --- Phase 3 ---

export const reportsApi = {
  create: (input: CreateReportRequest) => api.post<ReportDto>('/reports', input),
};

export const safetyApi = {
  block: (id: string, reason?: string) => api.post<{ ok: boolean }>(`/users/${id}/block`, { reason }),
  unblock: (id: string) => api.delete<{ ok: boolean }>(`/users/${id}/block`),
  blocked: (cursor?: string) => api.get<Page<BlockedUserRow>>('/users/me/blocked', { cursor }),
};

export const securityApi = {
  changePassword: (currentPassword: string, newPassword: string) =>
    api.post<{ ok: boolean }>('/auth/change-password', { currentPassword, newPassword }),
  enable2fa: () => api.post<{ ok: boolean }>('/auth/2fa/enable'),
  verify2fa: (code: string) => api.post<{ ok: boolean; twoFactorEnabled: boolean }>('/auth/2fa/verify', { code }),
  disable2fa: (currentPassword: string) =>
    api.post<{ ok: boolean; twoFactorEnabled: boolean }>('/auth/2fa/disable', { currentPassword }),
  sessions: () => api.get<SessionInfo[]>('/auth/sessions'),
  revokeSession: (id: string) => api.delete<{ ok: boolean }>(`/auth/sessions/${id}`),
  revokeOthers: () => api.delete<{ ok: boolean; revoked: number }>('/auth/sessions'),
};

export const preferencesApi = {
  get: () => api.get<UserPreferences>('/users/me/preferences'),
  update: (input: Partial<UserPreferences>) => api.put<UserPreferences>('/users/me/preferences', input),
  privacy: () => api.get<UserPrivacy>('/users/me/privacy'),
  updatePrivacy: (input: Partial<UserPrivacy>) => api.put<UserPrivacy>('/users/me/privacy', input),
};

export const helpApi = {
  categories: () => api.get<HelpCategoryDto[]>('/help/categories'),
  articles: (categorySlug?: string) => api.get<HelpArticleSummaryDto[]>('/help/articles', categorySlug ? { category: categorySlug } : undefined),
  article: (slug: string) => api.get<HelpArticleDto>(`/help/articles/${slug}`),
};

export const supportApi = {
  tickets: () => api.get<SupportTicketDto[]>('/support/tickets'),
  create: (input: { category: string; subject: string; message: string }) =>
    api.post<SupportTicketDetailDto>('/support/tickets', input),
  ticket: (id: string) => api.get<SupportTicketDetailDto>(`/support/tickets/${id}`),
  reply: (id: string, message: string) => api.post<SupportMessageDto>(`/support/tickets/${id}/messages`, { message }),
};

export const homeSectionsApi = {
  all: (params: { category?: string; language?: string; live?: boolean; sort?: string } = {}) =>
    api.get<{ sections: HomeSectionFeed[] }>('/discover/sections', {
      ...(params.category ? { category: params.category } : {}),
      ...(params.language ? { language: params.language } : {}),
      ...(params.live ? { live: 'true' } : {}),
      ...(params.sort ? { sort: params.sort } : {}),
    }),
};

export const discoveryApi = {
  liveNow: () => api.get<{ items: Room[] }>('/streams/live-now'),
  trending: () => api.get<{ items: Room[] }>('/trending'),
  /** `exclude` is a creator id — the server drops every room of that creator. */
  recommendations: (excludeCreatorId?: string) =>
    api.get<{ items: Room[] }>('/recommendations', excludeCreatorId ? { exclude: excludeCreatorId } : undefined),
  recommendedCreators: () => api.get<{ items: CreatorProfile[] }>('/recommendations/creators'),
  categoryStreams: (slug: string, sort?: string) =>
    api.get<{
      category: { id: string; name: string; slug: string; icon?: string | null; accentColor?: string | null };
      items: Room[];
      upcoming: Array<{
        id: string;
        title: string;
        description?: string | null;
        scheduledAt: string;
        creatorName?: string | null;
        creatorHandle?: string | null;
        avatarUrl?: string | null;
      }>;
    }>(`/categories/${slug}/streams`, sort ? { sort } : undefined),
  filters: (category?: string) =>
    api.get<{
      categories: Array<{ id: string; name: string; slug: string; icon?: string | null; accentColor?: string | null; subcategories: Array<{ id: string; name: string; slug: string }> }>;
      languages: string[];
      priceRange: { min: number; max: number };
      sorts: Array<{ value: string; label: string }>;
      specials: {
        country: Array<{ value: string; label: string; count: number }>;
        ageGroup: Array<{ value: string; label: string; count: number }>;
        ethnicity: Array<{ value: string; label: string; count: number }>;
        bodyType: Array<{ value: string; label: string; count: number }>;
        hairColor: Array<{ value: string; label: string; count: number }>;
        privateShows: { count: number };
        popular: { count: number };
      };
    }>('/search/filters', { category }),
};

export type DiscoveryFilters = Awaited<ReturnType<typeof discoveryApi.filters>>;
