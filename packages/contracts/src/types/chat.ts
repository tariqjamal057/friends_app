import type { MessageKind, MessageStatus } from '../enums';
import type { PublicUser } from './user';

export interface Message {
  id: string;
  conversationId: string;
  senderId: string;
  sender?: PublicUser;
  kind: MessageKind;
  content: string;
  status: MessageStatus;
  moderatedReason?: string | null;
  createdAt: string;
}

/**
 * `content` payload for `kind: 'image'` messages. Stored as a JSON string in
 * the same slot gift messages use, so one column carries every rich kind and
 * plain text stays plain. `url` is always an absolute path or https URL that
 * passed the upload MIME/size allowlist server-side.
 */
export interface ImageContent {
  url: string;
  mime?: string | null;
  width?: number | null;
  height?: number | null;
}

export interface Conversation {
  id: string;
  type: 'direct' | 'room';
  roomId?: string | null;
  lastMessageAt?: string | null;
}

export interface ConversationSummary extends Conversation {
  peer?: PublicUser | null;
  lastMessage?: Message | null;
  unreadCount: number;
}

/** One entry in a conversation's shared-media grid. */
export interface SharedMediaItem {
  messageId: string;
  url: string;
  createdAt: string;
}

/** One entry in a conversation's gifting history. */
export interface GiftHistoryItem {
  id: string;
  giftId: string | null;
  giftName: string | null;
  iconUrl: string | null;
  amountTokens: number;
  senderId: string;
  sentByMe: boolean;
  createdAt: string;
}

export interface GiftHistory {
  items: GiftHistoryItem[];
  /** Tokens sent by the requesting user across this conversation. */
  totalSentTokens: number;
}
