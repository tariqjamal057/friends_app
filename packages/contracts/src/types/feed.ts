export type FeedMediaType = 'photo' | 'video';
export type FeedAudience = 'public' | 'followers' | 'fan_club' | 'paid';
export type ChatAudienceMode = 'verified_users' | 'everyone' | 'followers' | 'fan_club';

export interface FeedPost {
  id: string;
  creatorId: string;
  mediaUrl: string;
  mediaType: FeedMediaType;
  caption?: string | null;
  audience: FeedAudience;
  /** Unlock price in tokens; only meaningful when `audience` is `paid`. */
  priceTokens: number;
  scheduledFor?: string | null;
  viewCount: number;
  likeCount: number;
  publishedAt?: string | null;
  createdAt: string;
}

export interface FeedPage {
  items: FeedPost[];
  total: number;
  page: number;
  pageSize: number;
  pages: number;
  totalViews: number;
}

export interface CreateFeedPostInput {
  mediaUrl: string;
  mediaType: FeedMediaType;
  caption?: string;
  audience: FeedAudience;
  priceTokens?: number;
  scheduledFor?: string;
}
