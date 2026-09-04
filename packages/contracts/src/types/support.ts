import type {
  TicketPriority,
  TicketSenderType,
  TicketStatus,
} from '../enums';

export interface HelpCategoryDto {
  id: string;
  name: string;
  slug: string;
  sortOrder: number;
  articleCount?: number;
}

export interface HelpArticleSummaryDto {
  id: string;
  title: string;
  slug: string;
  categoryId: string;
  categoryName?: string;
}

export interface HelpArticleDto extends HelpArticleSummaryDto {
  body: string;
  updatedAt: string;
}

export interface SupportTicketDto {
  id: string;
  userId: string;
  category: string;
  subject: string;
  status: TicketStatus;
  priority: TicketPriority;
  createdAt: string;
  updatedAt: string;
  messageCount?: number;
  lastMessageAt?: string | null;
  userName?: string | null;
}

export interface SupportMessageDto {
  id: string;
  ticketId: string;
  senderId?: string | null;
  senderName?: string | null;
  senderType: TicketSenderType;
  message: string;
  attachmentUrl?: string | null;
  createdAt: string;
}

export interface SupportTicketDetailDto extends SupportTicketDto {
  messages: SupportMessageDto[];
}

export interface CreateTicketRequest {
  category: string;
  subject: string;
  message: string;
}

export interface TicketReplyRequest {
  message: string;
  attachmentUrl?: string;
}

export interface UpdateTicketRequest {
  status?: TicketStatus;
  priority?: TicketPriority;
}
