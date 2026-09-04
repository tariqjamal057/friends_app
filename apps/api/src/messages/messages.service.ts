import { Injectable } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { HttpStatus } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.module';
import { UsersService } from '../users/users.service';
import { AppError } from '../common/app-error';
import { ErrorCode } from '../common/error-codes';
import { InternalEvent } from '../common/events';

const MESSAGE_SELECT = {
  id: true,
  conversationId: true,
  senderId: true,
  kind: true,
  content: true,
  status: true,
  moderatedReason: true,
  createdAt: true,
} as const;

@Injectable()
export class MessagesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly events: EventEmitter2,
    private readonly users: UsersService,
  ) {}

  async list(userId: string) {
    const memberships = await this.prisma.conversationMember.findMany({
      where: { userId, conversation: { type: 'direct' } },
      orderBy: { conversation: { lastMessageAt: 'desc' } },
      include: {
        conversation: {
          include: {
            members: { include: { user: true } },
            messages: { orderBy: { createdAt: 'desc' }, take: 1 },
          },
        },
      },
    });

    return Promise.all(
      memberships.map(async (m) => {
        const peerMember = m.conversation.members.find((mm) => mm.userId !== userId);
        const lastMessage = m.conversation.messages[0] ?? null;
        const unreadCount = await this.prisma.message.count({
          where: {
            conversationId: m.conversation.id,
            senderId: { not: userId },
            ...(m.lastReadAt ? { createdAt: { gt: m.lastReadAt } } : {}),
          },
        });
        return {
          id: m.conversation.id,
          type: m.conversation.type,
          lastMessageAt: m.conversation.lastMessageAt?.toISOString() ?? null,
          peer: peerMember ? this.publicUser(peerMember.user) : null,
          lastMessage: lastMessage ? { ...lastMessage, createdAt: lastMessage.createdAt.toISOString() } : null,
          unreadCount,
        };
      }),
    );
  }

  async open(userId: string, creatorId: string) {
    if (userId === creatorId) {
      throw new AppError({
        status: HttpStatus.BAD_REQUEST,
        code: ErrorCode.CANNOT_MESSAGE_USER,
        detail: 'You cannot message yourself.',
      });
    }

    const existing = await this.prisma.conversation.findFirst({
      where: {
        type: 'direct',
        members: { every: { userId: { in: [userId, creatorId] } } },
      },
    });
    if (existing) return { id: existing.id, type: existing.type, roomId: null };

    const conversation = await this.prisma.conversation.create({
      data: {
        type: 'direct',
        members: { create: [{ userId }, { userId: creatorId }] },
      },
    });
    return { id: conversation.id, type: conversation.type, roomId: null };
  }

  async messages(userId: string, conversationId: string, cursor?: string) {
    await this.assertMember(userId, conversationId);
    const items = await this.prisma.message.findMany({
      where: { conversationId },
      take: 50,
      skip: cursor ? 1 : 0,
      cursor: cursor ? { id: cursor } : undefined,
      orderBy: { createdAt: 'desc' },
      select: MESSAGE_SELECT,
    });
    return {
      items: items.map((m) => ({ ...m, createdAt: m.createdAt.toISOString() })),
      nextCursor: items.length === 50 ? items[items.length - 1]!.id : null,
    };
  }

  async send(userId: string, conversationId: string, content: string) {
    await this.assertMember(userId, conversationId);

    // Phase 3: block enforcement on DMs.
    const peerMember = await this.prisma.conversationMember.findFirst({
      where: { conversationId, userId: { not: userId } },
    });
    if (peerMember && (await this.users.areBlockedEitherWay(userId, peerMember.userId))) {
      throw new AppError({
        status: HttpStatus.FORBIDDEN,
        code: ErrorCode.CANNOT_MESSAGE_USER,
        detail: 'You cannot message this user.',
      });
    }

    const message = await this.prisma.message.create({
      data: { conversationId, senderId: userId, content, kind: 'text' },
      select: MESSAGE_SELECT,
    });
    await this.prisma.conversation.update({
      where: { id: conversationId },
      data: { lastMessageAt: new Date() },
    });

    this.events.emit(InternalEvent.DirectMessage, {
      conversationId,
      recipientId: peerMember?.userId,
      senderId: userId,
      message: { ...message, createdAt: message.createdAt.toISOString() },
    });
    return { ...message, createdAt: message.createdAt.toISOString() };
  }

  async markRead(userId: string, conversationId: string) {
    await this.assertMember(userId, conversationId);
    await this.prisma.conversationMember.update({
      where: { conversationId_userId: { conversationId, userId } },
      data: { lastReadAt: new Date() },
    });
    return { ok: true };
  }

  async block(userId: string, conversationId: string) {
    await this.assertMember(userId, conversationId);
    const peer = await this.prisma.conversationMember.findFirst({
      where: { conversationId, userId: { not: userId } },
    });
    if (!peer) {
      throw new AppError({
        status: HttpStatus.NOT_FOUND,
        code: ErrorCode.CONVERSATION_NOT_FOUND,
        detail: 'No other participant found.',
      });
    }
    await this.prisma.block.upsert({
      where: { blockerId_blockedId: { blockerId: userId, blockedId: peer.userId } },
      update: {},
      create: { blockerId: userId, blockedId: peer.userId },
    });
    return { ok: true };
  }

  async archive(userId: string, conversationId: string) {
    await this.assertMember(userId, conversationId);
    await this.prisma.conversationMember.delete({
      where: { conversationId_userId: { conversationId, userId } },
    });
    return { ok: true };
  }

  private async assertMember(userId: string, conversationId: string) {
    const conversation = await this.prisma.conversation.findFirst({
      where: { id: conversationId, members: { some: { userId } } },
    });
    if (!conversation) {
      throw new AppError({
        status: HttpStatus.NOT_FOUND,
        code: ErrorCode.CONVERSATION_NOT_FOUND,
        detail: 'Conversation not found.',
      });
    }
    return conversation;
  }

  private publicUser(user: { id: string; email: string | null; role: string; status: string; avatarUrl: string | null; createdAt: Date }) {
    return {
      id: user.id,
      email: user.email,
      role: user.role,
      status: user.status,
      avatarUrl: user.avatarUrl,
      createdAt: user.createdAt.toISOString(),
    };
  }
}
