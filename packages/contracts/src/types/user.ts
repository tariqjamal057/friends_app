import type { CreatorStatus, UserRole, UserStatus, VerificationStatus } from '../enums';
import type { CreatorGoal } from './show-settings';

export interface PublicUser {
  id: string;
  email?: string;
  phone?: string;
  role: UserRole;
  status: UserStatus;
  avatarUrl?: string | null;
  createdAt: string;
  presence?: CreatorStatus;
  /** Creator's current public live room, when broadcasting (null otherwise). */
  liveRoomId?: string | null;
  /**
   * Chosen public name. Null for accounts that never set one — callers should
   * fall back to the email local-part rather than showing a blank row.
   */
  displayName?: string | null;
  /** Creator-only: the @handle from CreatorProfile. Absent for viewers. */
  handle?: string | null;
  /** Creator-only: badge state backing the verified tick. */
  verificationStatus?: VerificationStatus;
  /** Creator-only: country shown in profile headers. */
  country?: string | null;
}

/** Private-chat request from a viewer to a creator (accepted opens a DM). */
export interface ChatRequest {
  id: string;
  creatorId: string;
  viewerId: string;
  status: 'requested' | 'accepted' | 'declined' | 'cancelled';
  createdAt: string;
  viewer?: {
    id: string;
    email: string;
    avatarUrl: string;
    displayName?: string | null;
  } | null;
  conversationId?: string | null;
}

export interface CreatorSocialLink {
  platform: string;
  url: string;
}

export interface CreatorProfile {
  userId: string;
  displayName: string;
  handle: string;
  bio?: string | null;
  avatarUrl?: string | null;
  bannerUrl?: string | null;
  categories: string[];
  subcategories: string[];
  languages: string[];
  country?: string | null;
  age?: number | null;
  ageGroup?: string | null;
  ethnicity?: string | null;
  bodyType?: string | null;
  hairColor?: string | null;
  eyeColor?: string | null;
  subculture?: string | null;
  interestedIn?: string[];
  socialLinks?: CreatorSocialLink[];
  privateShows: boolean;
  popular: boolean;
  verificationStatus: VerificationStatus;
  presence: CreatorStatus;
  liveRoomId?: string | null;
  followerCount: number;
  isFollowing?: boolean;
  /** The creator's live fundraising goal, or null when none is running. */
  goal?: CreatorGoal | null;
}

export interface SelfProfile extends PublicUser {
  displayName?: string | null;
  bio?: string | null;
  emailVerified: boolean;
  phoneVerified: boolean;
  twoFactorEnabled?: boolean;
}

export interface SessionInfo {
  id: string;
  deviceType?: string | null;
  os?: string | null;
  browser?: string | null;
  lastActiveAt: string;
  isCurrent: boolean;
}

export interface TipAmountOption {
  amountTokens: number;
  label?: string;
  iconUrl?: string | null;
}

export interface SessionRates {
  creatorId: string;
  voiceRatePerMinTokens: number;
  videoRatePerMinTokens: number;
  giftsEnabled?: boolean;
  /** Creator-configured custom tip presets (amounts viewers can 1-tap tip). */
  customTipAmounts?: TipAmountOption[];
  /** Creator-selected admin sticker ids; null/absent means every active one. */
  enabledGiftIds?: string[] | null;
}

// --- Phase 3 ---

export interface UserPreferences {
  autoplay: boolean;
  defaultQuality: 'auto' | '720p' | '480p';
  notifications: {
    live: boolean;
    gifts: boolean;
    messages: boolean;
    memberships: boolean;
  };
}

export interface UserPrivacy {
  dmPolicy: 'everyone' | 'followers' | 'none';
  showActivityStatus: boolean;
  showOnLiveDirectory: boolean;
}

export interface BlockedUserRow {
  id: string;
  displayName?: string | null;
  handle?: string | null;
  avatarUrl?: string | null;
  blockedAt: string;
  reason?: string | null;
}
