import type {
  PayoutMethod,
  PayoutStatus,
  UserRole,
  UserStatus,
  VerificationStatus,
} from '../enums';

export interface AdminUserRow {
  id: string;
  email?: string | null;
  phone?: string | null;
  role: UserRole;
  status: UserStatus;
  displayName?: string | null;
  avatarUrl?: string | null;
  twoFactorEnabled: boolean;
  createdAt: string;
  lastLoginAt?: string | null;
}

export interface AdminUserDetail extends AdminUserRow {
  bio?: string | null;
  creatorHandle?: string | null;
  verificationStatus?: VerificationStatus | null;
  followerCount?: number;
  tokenBalance?: number;
  reportCount?: number;
}

export interface UpdateAdminUserRequest {
  status?: UserStatus;
  role?: UserRole;
}

export interface AnalyticsSummary {
  totals: {
    users: number;
    creators: number;
    streamsToday: number;
    liveNow: number;
    openReports: number;
    openTickets: number;
    pendingVerifications: number;
  };
  tokens: {
    purchased7d: number;
    spent7d: number;
    revenueInr7d: number;
  };
  activity: {
    signups7d: number;
    dau: number;
    gifts7d: number;
    sessions7d: number;
  };
  topCreators: Array<{
    creatorId: string;
    handle: string;
    displayName: string;
    tokensReceived7d: number;
    viewerMinutes7d?: number;
  }>;
}

export interface AdminTransactionRow {
  id: string;
  userId: string;
  userName?: string | null;
  direction: 'credit' | 'debit';
  amountTokens: number;
  reason: string;
  refType?: string | null;
  balanceAfter: number;
  createdAt: string;
}

export interface AdminPayoutRow {
  id: string;
  creatorId: string;
  creatorName?: string | null;
  creatorHandle?: string | null;
  amountInr: number;
  tokens?: number | null;
  status: PayoutStatus;
  method: PayoutMethod;
  destination?: string | null;
  reference?: string | null;
  period: string;
  notes?: string | null;
  /** Set when the creator raised the request; those tokens are already escrowed. */
  requestedAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CreatePayoutRequest {
  creatorId: string;
  amountInr: number;
  tokens?: number;
  period: string;
  notes?: string;
}

export interface UpdatePayoutRequest {
  status: PayoutStatus;
  reference?: string;
  notes?: string;
}

export interface AdminPackageRow {
  id: string;
  name: string;
  tokens: number;
  bonusTokens: number;
  priceInr: number;
  active: boolean;
  popular: boolean;
  sortOrder: number;
}

export interface AdminCategoryRow {
  id: string;
  name: string;
  slug: string;
  icon?: string | null;
  accentColor?: string | null;
  sortOrder: number;
  active: boolean;
  roomCount?: number;
  subcategories: Array<{ id: string; name: string; slug: string; sortOrder: number; active: boolean }>;
}

export interface AuditLogDto {
  id: string;
  actorId: string | null;
  actorName?: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  metaJson?: unknown;
  ipHash?: string | null;
  createdAt: string;
}

export interface FeatureFlagDto {
  id: string;
  key: string;
  enabled: boolean;
  description?: string | null;
  roles: string[];
  updatedAt: string;
}

export interface UpdateFeatureFlagRequest {
  enabled?: boolean;
  roles?: string[];
  description?: string;
}

export interface VerificationRequestRow {
  userId: string;
  handle: string;
  displayName: string;
  avatarUrl?: string | null;
  verificationStatus: VerificationStatus;
  /** Uploaded government-ID document (served from the API's /uploads). */
  idDocumentUrl?: string | null;
  idDocumentUploadedAt?: string | null;
  documentUrl?: string | null;
  appliedAt?: string | null;
  categories: string[];
  followerCount: number;
}

export interface VerificationDecisionRequest {
  decision: 'approve' | 'reject';
  note?: string;
}
