import { Injectable } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { HttpStatus } from '@nestjs/common';
import type {
  SupportMessageDto,
  SupportTicketDetailDto,
  SupportTicketDto,
  TicketPriority,
  TicketStatus,
} from '@friend-live/contracts';
import { PrismaService } from '../prisma/prisma.module';
import { NotificationsService } from '../notifications/notifications.service';
import { AuditService } from '../audit/audit.service';
import { AppError } from '../common/app-error';
import { ErrorCode } from '../common/error-codes';

@Injectable()
export class SupportService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
    private readonly audit: AuditService,
    private readonly events: EventEmitter2,
  ) {}

  async listForUser(userId: string) {
    const items = await this.prisma.supportTicket.findMany({
      where: { userId },
      orderBy: { updatedAt: 'desc' },
      include: { messages: { orderBy: { createdAt: 'desc' }, take: 1 } },
    });
    return items.map((t) => this.serializeRow(t, t.messages[0]?.createdAt ?? t.createdAt));
  }

  async adminList(params: { status?: TicketStatus; cursor?: string }) {
    const items = await this.prisma.supportTicket.findMany({
      where: params.status ? { status: params.status } : undefined,
      orderBy: { updatedAt: 'desc' },
      take: 20,
      ...(params.cursor ? { skip: 1, cursor: { id: params.cursor } } : {}),
      include: {
        user: { select: { displayName: true, email: true } },
        messages: { orderBy: { createdAt: 'desc' }, take: 1 },
      },
    });
    return {
      items: items.map((t) => ({
        ...this.serializeRow(t, t.messages[0]?.createdAt ?? t.createdAt),
        userName: t.user.displayName ?? t.user.email,
      })),
      nextCursor: items.length === 20 ? items[items.length - 1]!.id : null,
    };
  }

  async create(userId: string, input: { category: string; subject: string; message: string }) {
    const ticket = await this.prisma.supportTicket.create({
      data: {
        userId,
        category: input.category,
        subject: input.subject,
        messages: {
          create: { senderId: userId, senderType: 'user', message: input.message },
        },
      },
      include: {
        messages: { include: { sender: { select: { displayName: true } } } },
      },
    });
    return this.serializeDetail(ticket);
  }

  async detail(ticketId: string, requesterId: string, isStaff: boolean) {
    const ticket = await this.prisma.supportTicket.findUnique({
      where: { id: ticketId },
      include: {
        user: { select: { displayName: true, email: true } },
        messages: {
          orderBy: { createdAt: 'asc' },
          include: { sender: { select: { displayName: true } } },
        },
      },
    });
    if (!ticket) {
      throw new AppError({ status: HttpStatus.NOT_FOUND, code: ErrorCode.TICKET_NOT_FOUND, detail: 'Ticket not found.' });
    }
    if (!isStaff && ticket.userId !== requesterId) {
      throw new AppError({ status: HttpStatus.FORBIDDEN, code: ErrorCode.FORBIDDEN, detail: 'Not your ticket.' });
    }
    return {
      ...this.serializeDetail(ticket),
      userName: ticket.user.displayName ?? ticket.user.email,
    };
  }

  async reply(
    ticketId: string,
    senderId: string,
    isStaff: boolean,
    input: { message: string; attachmentUrl?: string },
  ) {
    const ticket = await this.prisma.supportTicket.findUnique({ where: { id: ticketId } });
    if (!ticket) {
      throw new AppError({ status: HttpStatus.NOT_FOUND, code: ErrorCode.TICKET_NOT_FOUND, detail: 'Ticket not found.' });
    }
    if (!isStaff && ticket.userId !== senderId) {
      throw new AppError({ status: HttpStatus.FORBIDDEN, code: ErrorCode.FORBIDDEN, detail: 'Not your ticket.' });
    }
    if (ticket.status === 'closed') {
      throw new AppError({ status: HttpStatus.CONFLICT, code: ErrorCode.VALIDATION_FAILED, detail: 'This ticket is closed.' });
    }

    const message = await this.prisma.supportMessage.create({
      data: {
        ticketId,
        senderId,
        senderType: isStaff ? 'support' : 'user',
        message: input.message,
        attachmentUrl: input.attachmentUrl ?? null,
      },
      include: { sender: { select: { displayName: true } } },
    });

    // First staff reply moves the ticket to in_progress.
    if (isStaff && ticket.status === 'open') {
      await this.prisma.supportTicket.update({ where: { id: ticketId }, data: { status: 'in_progress' } });
    }

    // Notify the other party.
    if (isStaff) {
      await this.notifications.notify(ticket.userId, {
        type: 'system',
        title: `Support replied to "${ticket.subject}"`,
        body: input.message.slice(0, 120),
        data: { ticketId },
      });
    } else {
      const staff = await this.prisma.user.findMany({
        where: { role: { in: ['admin', 'support'] }, status: 'active' },
        select: { id: true },
      });
      await Promise.all(
        staff.map((s) =>
          this.notifications.notify(s.id, {
            type: 'action_required',
            title: 'Ticket update',
            body: `${ticket.subject}: new user reply.`,
            data: { ticketId },
          }),
        ),
      );
    }

    return this.serializeMessage(message);
  }

  async update(
    ticketId: string,
    staffId: string,
    input: { status?: TicketStatus; priority?: TicketPriority },
    ip?: string,
  ) {
    const ticket = await this.prisma.supportTicket.findUnique({ where: { id: ticketId } });
    if (!ticket) {
      throw new AppError({ status: HttpStatus.NOT_FOUND, code: ErrorCode.TICKET_NOT_FOUND, detail: 'Ticket not found.' });
    }
    const updated = await this.prisma.supportTicket.update({
      where: { id: ticketId },
      data: { ...(input.status ? { status: input.status } : {}), ...(input.priority ? { priority: input.priority } : {}) },
    });
    await this.audit.log({
      actorId: staffId,
      action: 'support.update_ticket',
      entityType: 'support_ticket',
      entityId: ticketId,
      meta: input,
      ip,
    });
    if (input.status === 'resolved' || input.status === 'closed') {
      await this.notifications.notify(ticket.userId, {
        type: 'system',
        title: `Ticket ${input.status}: ${ticket.subject}`,
        body: 'Your support ticket has been updated.',
        data: { ticketId },
      });
    }
    return this.serializeRow(updated, updated.updatedAt);
  }

  private serializeRow(
    t: {
      id: string;
      userId: string;
      category: string;
      subject: string;
      status: string;
      priority: string;
      createdAt: Date;
      updatedAt: Date;
      messages?: unknown[];
    },
    lastMessageAt: Date,
  ): SupportTicketDto {
    return {
      id: t.id,
      userId: t.userId,
      category: t.category,
      subject: t.subject,
      status: t.status as TicketStatus,
      priority: t.priority as TicketPriority,
      createdAt: t.createdAt.toISOString(),
      updatedAt: t.updatedAt.toISOString(),
      messageCount: Array.isArray(t.messages) ? t.messages.length : undefined,
      lastMessageAt: lastMessageAt.toISOString(),
    };
  }

  private serializeDetail(t: {
    id: string;
    userId: string;
    category: string;
    subject: string;
    status: string;
    priority: string;
    createdAt: Date;
    updatedAt: Date;
    messages: Array<{
      id: string;
      ticketId: string;
      senderId: string | null;
      senderType: string;
      message: string;
      attachmentUrl: string | null;
      createdAt: Date;
      sender: { displayName: string | null } | null;
    }>;
  }): SupportTicketDetailDto {
    return {
      ...this.serializeRow(t, t.updatedAt),
      messages: t.messages.map((m) => this.serializeMessage(m)),
    };
  }

  private serializeMessage(m: {
    id: string;
    ticketId: string;
    senderId: string | null;
    senderType: string;
    message: string;
    attachmentUrl: string | null;
    createdAt: Date;
    sender?: { displayName: string | null } | null;
  }): SupportMessageDto {
    void this.events;
    return {
      id: m.id,
      ticketId: m.ticketId,
      senderId: m.senderId,
      senderName: m.sender?.displayName ?? null,
      senderType: m.senderType as 'user' | 'support',
      message: m.message,
      attachmentUrl: m.attachmentUrl,
      createdAt: m.createdAt.toISOString(),
    };
  }
}
