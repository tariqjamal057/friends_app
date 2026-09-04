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
