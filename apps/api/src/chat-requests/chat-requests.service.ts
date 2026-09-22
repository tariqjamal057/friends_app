import { Injectable } from '@nestjs/common';
import { HttpStatus } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { PrismaService } from '../prisma/prisma.module';
import { MessagesService } from '../messages/messages.service';
import { AppError } from '../common/app-error';
import { ErrorCode } from '../common/error-codes';
import { InternalEvent } from '../common/events';

const VIEWER_SELECT = {
  id: true,
  email: true,
  avatarUrl: true,
  displayName: true,
};

interface ChatRequestRow {
  id: string;
  creatorId: string;
  viewerId: string;
  status: string;
  createdAt: Date;
  viewer?: {
    id: string;
    email: string | null;
    displayName: string | null;
    avatarUrl: string | null;
  } | null;
}

function serialize(row: ChatRequestRow) {
  return {
    id: row.id,
    creatorId: row.creatorId,
    viewerId: row.viewerId,
    status: row.status,
    createdAt: row.createdAt.toISOString(),
    viewer: row.viewer
      ? {
          id: row.viewer.id,
          email: row.viewer.email ?? '',
          displayName: row.viewer.displayName ?? null,
          avatarUrl: row.viewer.avatarUrl ?? '',
        }
      : null,
  };
}

@Injectable()
export class ChatRequestsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly messages: MessagesService,
    private readonly events: EventEmitter2,
  ) {}

  /** Viewer asks the creator to chat privately (resets any prior answer). */
  async request(viewerId: string, creatorId: string) {
    if (viewerId === creatorId) {
      throw new AppError({
        status: HttpStatus.BAD_REQUEST,
        code: ErrorCode.VALIDATION_FAILED,
        detail: 'You cannot request to chat with yourself.',
      });
    }
    const creator = await this.prisma.user.findUnique({
      where: { id: creatorId },
      select: { id: true, role: true },
    });
    if (!creator || creator.role !== 'creator') {
      throw new AppError({
        status: HttpStatus.NOT_FOUND,
        code: ErrorCode.USER_NOT_FOUND,
        detail: 'Creator not found.',
      });
    }

    const row = await this.prisma.chatRequest.upsert({
      where: { creatorId_viewerId: { creatorId, viewerId } },
      update: { status: 'requested' },
      create: { creatorId, viewerId, status: 'requested' },
      include: { viewer: { select: VIEWER_SELECT } },
    });
    if (row.status === 'requested') {
      this.events.emit(InternalEvent.ChatRequestIncoming, {
        requestId: row.id,
        creatorId,
        viewerId,
      });
    }
    return serialize(row);
  }

  /** Latest request state for the viewer's creator pair. */
  async mine(viewerId: string, creatorId: string) {
    const row = await this.prisma.chatRequest.findUnique({
      where: { creatorId_viewerId: { creatorId, viewerId } },
    });
    return row ? serialize(row) : null;
  }

  async pendingForCreator(creatorId: string) {
    const rows = await this.prisma.chatRequest.findMany({
      where: { creatorId, status: 'requested' },
      orderBy: { createdAt: 'desc' },
      take: 50,
      include: { viewer: { select: VIEWER_SELECT } },
    });
    return rows.map((r) => serialize(r));
  }

  async respond(id: string, creatorId: string, accept: boolean) {
    const request = await this.prisma.chatRequest.findUnique({ where: { id } });
    if (!request || request.creatorId !== creatorId) {
      throw new AppError({
        status: HttpStatus.NOT_FOUND,
        code: ErrorCode.VALIDATION_FAILED,
        detail: 'Chat request not found.',
      });
    }

    let conversationId: string | null = null;
    if (accept) {
      // Ensure the DM thread exists so both sides can go straight to chat.
      const conversation = await this.messages.open(
        creatorId,
        request.viewerId,
      );
      conversationId = conversation.id;
      await this.prisma.chatRequest.update({
        where: { id },
        data: { status: 'accepted' },
      });
      this.events.emit(InternalEvent.ChatRequestAccepted, {
        requestId: id,
        creatorId,
        viewerId: request.viewerId,
        conversationId,
      });
      return { ...serialize({ ...request, status: 'accepted', createdAt: request.createdAt }), conversationId };
    }

    await this.prisma.chatRequest.update({
      where: { id },
      data: { status: 'declined' },
    });
    this.events.emit(InternalEvent.ChatRequestDeclined, {
      requestId: id,
      creatorId,
      viewerId: request.viewerId,
    });
    return { ...serialize({ ...request, status: 'declined', createdAt: request.createdAt }), conversationId };
  }
}
