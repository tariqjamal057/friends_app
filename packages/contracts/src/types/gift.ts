export interface GiftCatalogItem {
  id: string;
  name: string;
  iconUrl?: string | null;
  tokenPrice: number;
}

export interface Gift {
  id: string;
  /** Null for a private-chat gift or a goal contribution — only live tips have a room. */
  roomId: string | null;
  /** Null for a live tip or a goal contribution. */
  conversationId: string | null;
  senderId: string;
  recipientId: string;
  /** Null for a custom tip amount and for every goal contribution. */
  giftId: string | null;
  amountTokens: number;
  createdAt: string;
}

/**
 * One supporter's tip, as the public feed on a creator's profile renders it.
 *
 * Carries a display name rather than an email: an account with no chosen name
 * is labelled generically instead, because this list is public and an email
 * local-part is more than a supporter signed up to publish. The same restraint
 * is why this reuses the label the live room already broadcasts rather than
 * inventing a second one.
 */
export interface CreatorTip {
  id: string;
  senderId: string;
  senderName: string;
  senderAvatarUrl?: string | null;
  /** Catalogue gift name, or a generic label for a custom amount / goal tip. */
  giftName: string;
  /** Catalogue sticker/emoji for the gift, when there is one. */
  iconUrl?: string | null;
  amountTokens: number;
  createdAt: string;
}

export interface CreatorTips {
  items: CreatorTip[];
}
