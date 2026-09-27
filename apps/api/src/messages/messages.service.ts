import { Injectable } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { HttpStatus } from '@nestjs/common';
import type { MessageKind, UserRole, UserStatus, VerificationStatus } from '@friend-live/contracts';
import { PrismaService } from '../prisma/prisma.module';
import { UsersService } from '../users/users.service';
import { AppError } from '../common/app-error';
import { ErrorCode } from '../common/error-codes';
import { InternalEvent } from '../common/events';
import { ALLOWED_IMAGE_MIME, MAX_IMAGE_FILE_SIZE, assertSafeUploadUrl } from '../uploads/upload-limits';

const SENDER_SELECT = {
  id: true,
  email: true,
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

/**
 * Kinds a client is allowed to author. `gift` and `system` are deliberately
 * absent: both carry server-derived economics or trust signals, so letting a
 * client post them would let it mint a fake tip line or a fake system notice.
 */
const CLIENT_SENDABLE_KINDS: readonly MessageKind[] = ['text', 'emoji', 'image'];

export interface ImageAttachmentInput {
  url: string;
  mime?: string | null;
  width?: number | null;
  height?: number | null;
  size?: number | null;
}

export interface SendMessageInput {
  content: string;
  kind?: MessageKind;
  attachment?: ImageAttachmentInput | null;
}

type UserWithCreatorProfile = {
  id: string;
  email: string | null;
  displayName: string | null;
  role: string;
  status: string;
  avatarUrl: string | null;
  createdAt: Date;
  creatorProfile?: {
    handle: string;
    country: string | null;
    verificationStatus: string;
  } | null;
};
/** `content` payload shape for `kind: 'image'`, mirroring the gift payload. */
function parseImageContent(content: string): { url: string } | null {
  try {
    const parsed = JSON.parse(content) as { url?: unknown };
    if (parsed && typeof parsed === 'object' && typeof parsed.url === 'string') {
      return { url: parsed.url };
    }
  } catch {
    // Not JSON — nothing to render.
  }
  return null;
}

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
            members: { include: { user: { include: { creatorProfile: true } } } },
            messages: { orderBy: { createdAt: 'desc' }, take: 1, select: MESSAGE_SELECT },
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
          lastMessage: lastMessage
            ? { ...lastMessage, createdAt: lastMessage.createdAt.toISOString() }
            : null,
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

  async send(userId: string, conversationId: string, input: SendMessageInput) {
    await this.assertMember(userId, conversationId);

    const kind = (input.kind ?? 'text') as MessageKind;
    if (!CLIENT_SENDABLE_KINDS.includes(kind)) {
      throw new AppError({
        status: HttpStatus.BAD_REQUEST,
        code: ErrorCode.VALIDATION_FAILED,
        detail: 'This message kind cannot be sent directly.',
      });
    }

    let content = input.content;
    if (kind === 'image') {
      content = JSON.stringify(this.validateAttachment(input.attachment));
    } else if (input.attachment) {
      throw new AppError({
        status: HttpStatus.BAD_REQUEST,
        code: ErrorCode.VALIDATION_FAILED,
        detail: 'Attachments are only supported on image messages.',
      });
    }

    if (!content.trim()) {
      throw new AppError({
        status: HttpStatus.BAD_REQUEST,
        code: ErrorCode.VALIDATION_FAILED,
        detail: 'Message cannot be empty.',
      });
    }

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
      data: { conversationId, senderId: userId, content, kind },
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

  /**
   * Images shared in this conversation, newest first, for the thread's
   * media grid. The url lives inside `content` (a JSON string), so the page is
   * over-fetched and then trimmed rather than filtering in SQL — `kind`
   * already narrows it to a small set.
   */
  async sharedMedia(userId: string, conversationId: string) {
    await this.assertMember(userId, conversationId);
    const rows = await this.prisma.message.findMany({
      where: { conversationId, kind: 'image' },
      orderBy: { createdAt: 'desc' },
      take: 30,
      select: { id: true, content: true, createdAt: true },
    });
    const items = rows
      .map((r) => {
        const image = parseImageContent(r.content);
        return image
          ? { messageId: r.id, url: image.url, createdAt: r.createdAt.toISOString() }
          : null;
      })
      .filter((v): v is { messageId: string; url: string; createdAt: string } => v !== null)
      .slice(0, 12);
    return { items };
  }

  /**
   * Gifts sent in this conversation. Reads the `conversationId` scope that
   * landed alongside the DM gifting schema; room-scoped gifts are excluded by
   * the where clause. Empty until conversation gifts can be sent.
   */
  async giftHistory(userId: string, conversationId: string) {
    await this.assertMember(userId, conversationId);
    const rows = await this.prisma.gift.findMany({
      where: { conversationId },
      orderBy: { createdAt: 'desc' },
      take: 50,
      include: { gift: { select: { name: true, iconUrl: true } } },
    });
    const items = rows.map((g) => ({
      id: g.id,
      giftId: g.giftId,
      giftName: g.gift?.name ?? null,
      iconUrl: g.gift?.iconUrl ?? null,
      amountTokens: g.amountTokens,
      senderId: g.senderId,
      sentByMe: g.senderId === userId,
      createdAt: g.createdAt.toISOString(),
    }));
    return {
      items,
      totalSentTokens: items.filter((i) => i.sentByMe).reduce((sum, i) => sum + i.amountTokens, 0),
    };
  }

  /**
   * The upload endpoint already enforced MIME and size before the file was
   * ever written, so this re-check is defence in depth against a forged
   * payload rather than the primary gate.
   */
  private validateAttachment(attachment?: ImageAttachmentInput | null) {
    if (!attachment?.url) {
      throw new AppError({
        status: HttpStatus.BAD_REQUEST,
        code: ErrorCode.VALIDATION_FAILED,
        detail: 'An image message needs an uploaded file.',
      });
    }
    if (attachment.mime && !ALLOWED_IMAGE_MIME.has(attachment.mime)) {
      throw new AppError({
        status: HttpStatus.BAD_REQUEST,
        code: ErrorCode.VALIDATION_FAILED,
        detail: 'Only JPEG, PNG, WEBP and HEIC images can be shared.',
      });
    }
    if (typeof attachment.size === 'number' && attachment.size > MAX_IMAGE_FILE_SIZE) {
      throw new AppError({
        status: HttpStatus.BAD_REQUEST,
        code: ErrorCode.VALIDATION_FAILED,
        detail: 'Images must be 10 MB or smaller.',
      });
    }
    // assertSafeUploadUrl raises BadRequestException, which the API layer
    // already maps to a 400 with a readable detail.
    const url = assertSafeUploadUrl(attachment.url);
    return {
      url,
      mime: attachment.mime ?? null,
      width: attachment.width ?? null,
      height: attachment.height ?? null,
    };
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

  private publicUser(user: UserWithCreatorProfile) {
    return {
      id: user.id,
      email: user.email,
      displayName: user.displayName,
      role: user.role as UserRole,
      status: user.status as UserStatus,
      avatarUrl: user.avatarUrl,
      createdAt: user.createdAt.toISOString(),
      // Creator-only fields: a viewer peer has no CreatorProfile, so these
      // come back null and the UI simply omits the handle/verified badge.
      handle: user.creatorProfile?.handle ?? null,
      country: user.creatorProfile?.country ?? null,
      verificationStatus: (user.creatorProfile?.verificationStatus ?? 'unverified') as VerificationStatus,
    };
  }
}
