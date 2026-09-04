import { Injectable } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { HttpStatus } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.module';
import { LedgerService } from '../wallet/ledger.service';
import { AppError } from '../common/app-error';
import { ErrorCode } from '../common/error-codes';
import { InternalEvent } from '../common/events';

@Injectable()
export class GiftsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly ledger: LedgerService,
    private readonly events: EventEmitter2,
  ) {}

  async catalog() {
    return this.prisma.giftCatalog.findMany({
      where: { active: true },
      orderBy: { sortOrder: 'asc' },
    });
  }

  async send(senderId: string, roomId: string, giftId: string, idempotencyKey: string) {
    const room = await this.prisma.room.findUnique({ where: { id: roomId } });
    if (!room) {
      throw new AppError({
        status: HttpStatus.NOT_FOUND,
        code: ErrorCode.ROOM_NOT_FOUND,
        detail: 'Room not found.',
      });
    }

    const gift = await this.prisma.giftCatalog.findUnique({ where: { id: giftId } });
    if (!gift || !gift.active) {
      throw new AppError({
        status: HttpStatus.NOT_FOUND,
        code: ErrorCode.GIFT_NOT_FOUND,
        detail: 'Gift not found.',
      });
    }

    const key = `gift:${idempotencyKey}`;
    const result = await this.ledger.debit(senderId, gift.tokenPrice, {
      reason: 'gift',
      refType: 'gift',
      refId: giftId,
      idempotencyKey: key,
    });

    if (result.replayed) {
      return { ok: true, balance: await this.ledger.balance(senderId) };
    }

    try {
      const record = await this.prisma.gift.create({
        data: {
          roomId,
          senderId,
          recipientId: room.creatorId,
          giftId,
          amountTokens: gift.tokenPrice,
          idempotencyKey: key,
        },
      });
      void record;

      const [sender, conversation] = await Promise.all([
        this.prisma.user.findUnique({ where: { id: senderId }, select: { displayName: true } }),
        room.type === 'public'
          ? this.prisma.conversation.findFirst({ where: { roomId, type: 'room' }, select: { id: true } })
          : null,
      ]);
      const giftInfo = {
        giftId,
        giftName: gift.name,
        iconUrl: gift.iconUrl,
        amountTokens: gift.tokenPrice,
      };

      // Public-room tips become chat lines so late joiners and reconnecting
      // clients see them via the normal backlog/cursor flow.
      if (conversation) {
        const message = await this.prisma.message.create({
          data: {
            conversationId: conversation.id,
            senderId,
            kind: 'gift',
            content: JSON.stringify(giftInfo),
          },
          select: { id: true, createdAt: true },
        });
        this.events.emit(InternalEvent.ChatMessage, {
          roomId,
          message: {
            id: message.id,
            conversationId: conversation.id,
            senderId,
            kind: 'gift',
            content: JSON.stringify(giftInfo),
            status: 'sent',
            moderatedReason: null,
            createdAt: message.createdAt.toISOString(),
          },
        });
      }

      this.events.emit(InternalEvent.GiftSent, {
        roomId,
        senderId,
        recipientId: room.creatorId,
        ...giftInfo,
        senderName: sender?.displayName ?? 'someone',
      });
    } catch (err) {
      if (!(err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002')) {
        throw err;
      }
    }

    return { ok: true, balance: result.entry.balanceAfter };
  }
}
