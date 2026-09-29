import { Injectable } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { HttpStatus } from '@nestjs/common';
import type { MessageKind } from '@friend-live/contracts';
import { PrismaService } from '../prisma/prisma.module';
import { AppError } from '../common/app-error';
import { ErrorCode } from '../common/error-codes';
import { InternalEvent } from '../common/events';

/**
 * Room chat carries the sender alongside the message, matching the direct
 * message service. Without it a client can only render a room line as a
 * bare `senderId`, and a viewer who has already left the room can never be
 * named at all — the participant roster is only the people present *now*.
 *
 * `email` is deliberately absent: a public room fans this out to every
 * viewer, and a chat line needs a name, a picture and a role — not an
 * address. A direct message has two participants, which is a different
 * calculation.
 */
const SENDER_SELECT = {
  id: true,
  displayName: true,
  avatarUrl: true,
  role: true,
  status: true,
  createdAt: true,
} as const;

const MESSAGE_SELECT = {
  id: true,
  conversationId: true,
  senderId: true,
  kind: true,
  content: true,
  status: true,
  moderatedReason: true,
  createdAt: true,
  sender: { select: SENDER_SELECT },
} as const;

@Injectable()
export class ChatService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly events: EventEmitter2,
  ) {}

  async getMessages(conversationId: string, cursor?: string) {
    const conversation = await this.prisma.conversation.findUnique({ where: { id: conversationId } });
    if (!conversation) {
      throw new AppError({
        status: HttpStatus.NOT_FOUND,
        code: ErrorCode.CONVERSATION_NOT_FOUND,
        detail: 'Conversation not found.',
      });
    }
    const messages = await this.prisma.message.findMany({
      where: { conversationId },
      take: 50,
      skip: cursor ? 1 : 0,
      cursor: cursor ? { id: cursor } : undefined,
      orderBy: { createdAt: 'desc' },
      select: MESSAGE_SELECT,
    });
    return {
      items: messages.map((m) => ({ ...m, createdAt: m.createdAt.toISOString() })),
      nextCursor: messages.length === 50 ? messages[messages.length - 1]!.id : null,
    };
  }

  /**
   * Reconnect-safe backlog: only messages newer than the anchor message.
   * Falls back to the standard recent window when the anchor is unknown.
   */
  async getMessagesSince(conversationId: string, sinceMessageId: string) {
    const anchor = await this.prisma.message.findUnique({
      where: { id: sinceMessageId },
      select: { createdAt: true },
    });
    if (!anchor) return this.getMessages(conversationId);
    const messages = await this.prisma.message.findMany({
      where: { conversationId, createdAt: { gt: anchor.createdAt } },
      orderBy: { createdAt: 'asc' },
      take: 100,
      select: MESSAGE_SELECT,
    });
    return {
      items: messages.map((m) => ({ ...m, createdAt: m.createdAt.toISOString() })),
      nextCursor: null,
    };
  }

  async sendMessage(
    conversationId: string,
    senderId: string,
    content: string,
    kind: MessageKind = 'text',
    roomId?: string,
  ) {
    const message = await this.prisma.message.create({
      data: { conversationId, senderId, content, kind },
      select: MESSAGE_SELECT,
    });
    await this.prisma.conversation.update({
      where: { id: conversationId },
      data: { lastMessageAt: new Date() },
    });

    const payload = {
      roomId,
      message: { ...message, createdAt: message.createdAt.toISOString() },
    };
    this.events.emit(InternalEvent.ChatMessage, payload);
    return payload.message;
  }

  async conversationForRoom(roomId: string) {
    const conversation = await this.prisma.conversation.findFirst({
      where: { roomId, type: 'room' },
    });
    if (!conversation) {
      throw new AppError({
        status: HttpStatus.NOT_FOUND,
        code: ErrorCode.CONVERSATION_NOT_FOUND,
        detail: 'Room chat not found.',
      });
    }
    return conversation;
  }

  /**
   * Conversation thread for a 1:1 session's private chat. Sessions have no
   * Room row, so the thread is a `session`-typed conversation pinned to the
   * creator/viewer pair (shared across their sessions — one ongoing DM).
   */
  async conversationForSession(sessionId: string) {
    const session = await this.prisma.privateSession.findUnique({
      where: { id: sessionId },
      select: { creatorId: true, viewerId: true },
    });
    if (!session) {
      throw new AppError({
        status: HttpStatus.NOT_FOUND,
        code: ErrorCode.CONVERSATION_NOT_FOUND,
        detail: 'Session chat not found.',
      });
    }
    const pair = [session.creatorId, session.viewerId];
    const conversation = await this.prisma.conversation.findFirst({
      where: {
        type: 'session',
        members: { every: { userId: { in: pair } } },
      },
      orderBy: { createdAt: 'asc' },
      include: { _count: { select: { members: true } } },
    });
    if (conversation && conversation._count.members === 2) return conversation;
    return this.prisma.conversation.create({
      data: {
        type: 'session',
        members: { create: pair.map((userId) => ({ userId })) },
      },
    });
  }
}
