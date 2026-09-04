import type { MembershipPeriod, MembershipStatus } from '../enums';

export interface MembershipPlan {
  id: string;
  creatorId: string;
  name: string;
  priceTokens: number;
  period: MembershipPeriod;
  benefits: string[];
  active: boolean;
}

export interface Membership {
  id: string;
  userId: string;
  planId: string;
  plan?: MembershipPlan;
  status: MembershipStatus;
  startedAt: string;
  renewsAt?: string | null;
  cancelledAt?: string | null;
}
