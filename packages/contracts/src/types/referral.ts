export type ReferralStatus = 'signed_up' | 'verifying' | 'live';

export interface ReferralLink {
  code: string;
  url: string;
}

export interface ReferralTier {
  min: number;
  label: string;
  tokens: number;
}

export interface ReferralSummary {
  signedUp: number;
  verifying: number;
  wentLive: number;
  tokensEarned: number;
  firstReferralAt?: string | null;
  tier: ReferralTier;
  /** Share of a referred creator's own earnings, paid for `earningsShareDays`. */
  earningsSharePct: number;
  earningsShareDays: number;
}

export interface Referral {
  id: string;
  displayName: string;
  handle: string;
  avatarUrl?: string | null;
  joinedAt: string;
  status: ReferralStatus;
  tokensEarned: number;
}

export interface ReferralPage {
  items: Referral[];
  total: number;
  page: number;
  pageSize: number;
  pages: number;
}
