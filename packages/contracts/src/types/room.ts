import type { HomeSectionType, RoomStatus, RoomType } from '../enums';
import type { PublicUser } from './user';

export interface Category {
  id: string;
  name: string;
  slug: string;
  icon?: string | null;
  accentColor?: string | null;
  sortOrder: number;
  active: boolean;
}

export interface Subcategory {
  id: string;
  name: string;
  slug: string;
  sortOrder: number;
  active: boolean;
}

export interface CategoryNode extends Category {
  subcategories: Subcategory[];
}

export interface Room {
  id: string;
  creatorId: string;
  creator: PublicUser & { handle?: string; displayName?: string; avatarUrl?: string | null };
  type: RoomType;
  title: string;
  description?: string | null;
  categoryId?: string | null;
  category?: Category | null;
  subcategoryId?: string | null;
  subcategory?: Subcategory | null;
  language?: string | null;
  status: RoomStatus;
  priceTokens: number;
  participantLimit: number;
  currentParticipants: number;
  startedAt?: string | null;
  endedAt?: string | null;
  parentRoomId?: string | null;
  scheduledForAt?: string | null;
  createdAt: string;
}

export interface RoomParticipant {
  roomId: string;
  user: PublicUser;
  role: 'viewer' | 'creator' | 'moderator';
  muted: boolean;
  joinedAt: string;
}

export interface MediaToken {
  routerRtpCapabilities: unknown;
  producerTransportOptions?: unknown;
  consumerTransportOptions?: unknown;
}

// --- Dynamic homepage sections (admin-configured) ---

export interface HomeSectionCreatorRef {
  id: string;
  handle?: string | null;
  displayName?: string | null;
  avatarUrl?: string | null;
}

export interface HomeSectionConfig {
  id: string;
  title: string;
  slug: string;
  type: HomeSectionType;
  categoryId?: string | null;
  categoryName?: string | null;
  subcategoryId?: string | null;
  subcategoryName?: string | null;
  creatorIds: string[];
  creators?: HomeSectionCreatorRef[];
  take: number;
  sortOrder: number;
  active: boolean;
}

export interface HomeSectionFeed {
  id: string;
  title: string;
  slug: string;
  type: HomeSectionType;
  items: Room[];
}
