/** Shared enums / union types used across the platform. */

export const UserRole = {
  viewer: 'viewer',
  creator: 'creator',
  moderator: 'moderator',
  support: 'support',
  admin: 'admin',
} as const;
export type UserRole = (typeof UserRole)[keyof typeof UserRole];

export const UserStatus = {
  active: 'active',
  pending_approval: 'pending_approval',
  restricted: 'restricted',
  suspended: 'suspended',
  banned: 'banned',
} as const;
export type UserStatus = (typeof UserStatus)[keyof typeof UserStatus];

export const RoomType = {
  public: 'public',
  paid_group: 'paid_group',
  private_group: 'private_group',
  private_voice: 'private_voice',
  private_video: 'private_video',
} as const;
export type RoomType = (typeof RoomType)[keyof typeof RoomType];

export const RoomStatus = {
  scheduled: 'scheduled',
  live: 'live',
  paused: 'paused',
  ended: 'ended',
  cancelled: 'cancelled',
} as const;
export type RoomStatus = (typeof RoomStatus)[keyof typeof RoomStatus];

export const CreatorStatus = {
  offline: 'offline',
  online: 'online',
  live: 'live',
  private_group: 'private_group',
  one_to_one: 'one_to_one',
} as const;
export type CreatorStatus = (typeof CreatorStatus)[keyof typeof CreatorStatus];

export const ParticipantRole = {
  viewer: 'viewer',
  creator: 'creator',
  moderator: 'moderator',
} as const;
export type ParticipantRole = (typeof ParticipantRole)[keyof typeof ParticipantRole];

export const VerificationStatus = {
  unverified: 'unverified',
  pending: 'pending',
  verified: 'verified',
  rejected: 'rejected',
} as const;
export type VerificationStatus = (typeof VerificationStatus)[keyof typeof VerificationStatus];

export const MessageKind = {
  text: 'text',
  emoji: 'emoji',
  system: 'system',
  gift: 'gift',
  image: 'image',
} as const;
export type MessageKind = (typeof MessageKind)[keyof typeof MessageKind];

export const MessageStatus = {
  sent: 'sent',
  delivered: 'delivered',
  read: 'read',
  moderated: 'moderated',
  failed: 'failed',
} as const;
export type MessageStatus = (typeof MessageStatus)[keyof typeof MessageStatus];

export const OtpPurpose = {
  register: 'register',
  login: 'login',
  reset: 'reset',
  two_factor_enable: 'two_factor_enable',
  two_factor_login: 'two_factor_login',
} as const;
export type OtpPurpose = (typeof OtpPurpose)[keyof typeof OtpPurpose];

export const ConnectionState = {
  connecting: 'connecting',
  live: 'live',
  paused: 'paused',
  reconnecting: 'reconnecting',
  ended: 'ended',
} as const;
export type ConnectionState = (typeof ConnectionState)[keyof typeof ConnectionState];

export const LedgerDirection = {
  credit: 'credit',
  debit: 'debit',
} as const;
export type LedgerDirection = (typeof LedgerDirection)[keyof typeof LedgerDirection];

export const LedgerReason = {
  purchase: 'purchase',
  gift: 'gift',
  group_room: 'group_room',
  private_session: 'private_session',
  membership: 'membership',
  refund: 'refund',
  bonus: 'bonus',
  promo: 'promo',
  payout: 'payout',
} as const;
export type LedgerReason = (typeof LedgerReason)[keyof typeof LedgerReason];

export const PaymentOrderStatus = {
  created: 'created',
  paid: 'paid',
  failed: 'failed',
  refunded: 'refunded',
} as const;
export type PaymentOrderStatus = (typeof PaymentOrderStatus)[keyof typeof PaymentOrderStatus];

export const PrivateSessionType = {
  voice: 'voice',
  video: 'video',
} as const;
export type PrivateSessionType = (typeof PrivateSessionType)[keyof typeof PrivateSessionType];

export const PrivateSessionStatus = {
  requested: 'requested',
  accepted: 'accepted',
  in_progress: 'in_progress',
  ended: 'ended',
  declined: 'declined',
  cancelled: 'cancelled',
} as const;
export type PrivateSessionStatus = (typeof PrivateSessionStatus)[keyof typeof PrivateSessionStatus];

export const MembershipPeriod = {
  monthly: 'monthly',
  one_time: 'one_time',
} as const;
export type MembershipPeriod = (typeof MembershipPeriod)[keyof typeof MembershipPeriod];

export const MembershipStatus = {
  active: 'active',
  expired: 'expired',
  cancelled: 'cancelled',
} as const;
export type MembershipStatus = (typeof MembershipStatus)[keyof typeof MembershipStatus];

export const NotificationType = {
  activity: 'activity',
  live: 'live',
  transaction: 'transaction',
  system: 'system',
  action_required: 'action_required',
} as const;
export type NotificationType = (typeof NotificationType)[keyof typeof NotificationType];

// --- Phase 3 ---

export const ReportTargetType = {
  user: 'user',
  stream: 'stream',
  message: 'message',
} as const;
export type ReportTargetType = (typeof ReportTargetType)[keyof typeof ReportTargetType];

export const ReportStatus = {
  open: 'open',
  in_review: 'in_review',
  actioned: 'actioned',
  dismissed: 'dismissed',
} as const;
export type ReportStatus = (typeof ReportStatus)[keyof typeof ReportStatus];

export const ModerationActionType = {
  warn: 'warn',
  mute: 'mute',
  ban: 'ban',
  block: 'block',
  suspend: 'suspend',
} as const;
export type ModerationActionType = (typeof ModerationActionType)[keyof typeof ModerationActionType];

export const TicketStatus = {
  open: 'open',
  in_progress: 'in_progress',
  resolved: 'resolved',
  closed: 'closed',
} as const;
export type TicketStatus = (typeof TicketStatus)[keyof typeof TicketStatus];

export const TicketPriority = {
  low: 'low',
  normal: 'normal',
  high: 'high',
  urgent: 'urgent',
} as const;
export type TicketPriority = (typeof TicketPriority)[keyof typeof TicketPriority];

export const TicketSenderType = {
  user: 'user',
  support: 'support',
} as const;
export type TicketSenderType = (typeof TicketSenderType)[keyof typeof TicketSenderType];

export const PayoutStatus = {
  /** Raised by the creator from the wallet; tokens are already in escrow. */
  requested: 'requested',
  pending: 'pending',
  processing: 'processing',
  paid: 'paid',
  failed: 'failed',
} as const;
export type PayoutStatus = (typeof PayoutStatus)[keyof typeof PayoutStatus];

/** Statuses that still hold escrowed tokens and block a new request. */
export const OPEN_PAYOUT_STATUSES: readonly PayoutStatus[] = ['requested', 'pending', 'processing'];

export const PayoutMethod = {
  bank_transfer: 'bank_transfer',
  upi: 'upi',
  paypal: 'paypal',
} as const;
export type PayoutMethod = (typeof PayoutMethod)[keyof typeof PayoutMethod];

export const ScheduledStreamStatus = {
  scheduled: 'scheduled',
  cancelled: 'cancelled',
  completed: 'completed',
} as const;
export type ScheduledStreamStatus =
  (typeof ScheduledStreamStatus)[keyof typeof ScheduledStreamStatus];

// --- Scheduled private calls ---

export const CallMode = {
  one_to_one: 'one_to_one',
  group: 'group',
} as const;
export type CallMode = (typeof CallMode)[keyof typeof CallMode];

export const CallKind = {
  voice: 'voice',
  video: 'video',
} as const;
export type CallKind = (typeof CallKind)[keyof typeof CallKind];

export const CallStatus = {
  scheduled: 'scheduled',
  live: 'live',
  completed: 'completed',
  cancelled: 'cancelled',
} as const;
export type CallStatus = (typeof CallStatus)[keyof typeof CallStatus];

export const CallBookingStatus = {
  booked: 'booked',
  joined: 'joined',
  cancelled: 'cancelled',
  refunded: 'refunded',
} as const;
export type CallBookingStatus = (typeof CallBookingStatus)[keyof typeof CallBookingStatus];

// --- Homepage sections ---

export const HomeSectionType = {
  top_viewed: 'top_viewed',
  recently_opened: 'recently_opened',
  recommendations: 'recommendations',
  category: 'category',
  subcategory: 'subcategory',
  models: 'models',
} as const;
export type HomeSectionType = (typeof HomeSectionType)[keyof typeof HomeSectionType];
