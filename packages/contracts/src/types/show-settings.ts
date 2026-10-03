import type { ChatAudienceMode, FeedAudience } from './feed';

/**
 * "My Show Settings" — the studio settings console's own document. Split out
 * of the profile type because these fields are tuned between shows and read
 * as one surface, while the profile is about who you are.
 *
 * The activity lists reuse the same two arrays the onboarding wizard fills
 * (`CreatorProfile.interestedIn` / `specifics`), so a creator's answers carry
 * from signup into their show without a second form.
 */
export interface ShowSettings {
  publicActivities: string[];
  privateActivities: string[];
  privateShows: boolean;
  offlineStatus?: string | null;
  coverImageUrl?: string | null;
  teaserVideoUrl?: string | null;
  personalOffersEnabled: boolean;
  personalOfferDiscount: number;
  personalOffersShown: number;
  personalOffersActive: number;
  todayTopic?: string | null;
  showGoalLabel?: string | null;
  showGoalTokens: number;
  showGoalStartedAt?: string | null;
  /**
   * Tokens raised toward the goal since it was published, summed from the
   * earnings rollups — the same figure viewers see, so the host and the
   * audience are never looking at different numbers.
   */
  showGoalRaised: number;
  xAutopost: boolean;
  recordPublic: boolean;
  recordPrivate: boolean;
  recordPricePerMinToken: number;
  whoCanChat: ChatAudienceMode;
  kingOfRoomTokens: number;
  interactiveToyProvider?: string | null;
}

export type UpdateShowSettingsInput = Partial<
  Omit<ShowSettings, 'personalOffersShown' | 'personalOffersActive' | 'showGoalRaised'>
>;

/**
 * A creator's fundraising goal, as fans see it. `raised` is derived from the
 * creator's earnings rollups since `startedAt` rather than stored, so it can
 * never drift from the ledger. A goal with no target is simply absent —
 * callers should treat `null` as "this creator has no goal running".
 */
export interface CreatorGoal {
  label: string;
  /** Tokens the creator is aiming for. Always > 0 on a present goal. */
  target: number;
  /** Tokens earned toward the goal since `startedAt`. */
  raised: number;
  startedAt: string;
}

/** The full creator rate card, as returned by `GET /studio/rates`. */
export interface CreatorRateCard {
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
  customTipAmounts: { amountTokens: number; label?: string; iconUrl?: string | null }[];
  /** null = every admin-defined platform sticker is offered. */
  enabledGiftIds: string[] | null;
  scheduleLeadMinutes: number;
}

/** The "Your Pricing" card's rows — label plus the rate it drives. */
export interface PricingRow {
  key: keyof CreatorRateCard;
  label: string;
  /** Per-minute, or per-ticket for the ticket show. */
  unit: 'per_minute' | 'per_ticket';
}

export const PRICING_ROWS: PricingRow[] = [
  { key: 'voiceRatePerMinTokens', label: 'Private voice', unit: 'per_minute' },
  { key: 'videoRatePerMinTokens', label: 'Private video', unit: 'per_minute' },
  { key: 'privateRatePerMinTokens', label: 'Private show', unit: 'per_minute' },
  { key: 'exclusivePrivateRatePerMinTokens', label: 'Exclusive private', unit: 'per_minute' },
  { key: 'spyingRatePerMinTokens', label: 'Spying', unit: 'per_minute' },
  { key: 'groupShowRatePerMinTokens', label: 'Group show', unit: 'per_minute' },
  { key: 'ticketShowPriceTokens', label: 'Ticket show', unit: 'per_ticket' },
];

/** Show activities a creator can tick. Free-form strings, so the app can add
 *  to these without a migration — the studio renders this list as the
 *  suggestions and persists whatever is ticked. */
export const PUBLIC_ACTIVITIES = [
  'Dance',
  'Sing',
  'Yoga',
  'Cooking',
  'Art & craft',
  'Language chat',
  'Chat & company',
  'Games',
] as const;

export const PRIVATE_ACTIVITIES = [
  'Roleplay',
  'Requests',
  'Interactive toys',
  'Cam2Cam',
  'Voice only',
  'Light show',
] as const;

export const EXCLUSIVE_ACTIVITIES = ['Fantasy roleplay', 'VR request', 'Custom scenario'] as const;

/** Who may type in the public room. */
export const CHAT_AUDIENCE_OPTIONS: { value: ChatAudienceMode; label: string }[] = [
  { value: 'verified_users', label: 'Registered users with verified emails (recommended)' },
  { value: 'everyone', label: 'Everyone' },
  { value: 'followers', label: 'Followers only' },
  { value: 'fan_club', label: 'Fan Club members only' },
];

/** Fan Club discount ladder shown under "Your Pricing". */
export const FAN_CLUB_DISCOUNTS = [
  { tier: 'Bronze', pct: 10 },
  { tier: 'Silver', pct: 20 },
  { tier: 'Gold', pct: 30 },
] as const;

/** The audiences a feed post can be gated behind. */
export const FEED_AUDIENCE_LABELS: Record<FeedAudience, string> = {
  public: 'Public',
  followers: 'Followers',
  fan_club: 'Fan Club',
  paid: 'Pay to unlock',
};
