import { Injectable } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { HttpStatus } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.module';
import { LedgerService } from '../wallet/ledger.service';
import { AppError } from '../common/app-error';
import { ErrorCode } from '../common/error-codes';
import { InternalEvent } from '../common/events';
import { parseTipAmounts, type TipAmountOption } from '../studio/studio.service';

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

  /**
   * Send a tip. Either a catalog `giftId` (classic gift) or a custom
   * `amountTokens` that must exactly match one of the creator's configured
   * tip presets — client-supplied amounts are never trusted blindly.
   */
  async send(
    senderId: string,
    roomId: string,
    giftId: string | null,
    idempotencyKey: string,
    amountTokens?: number,
  ) {
    const room = await this.prisma.room.findUnique({ where: { id: roomId } });
    if (!room) {
      throw new AppError({
        status: HttpStatus.NOT_FOUND,
        code: ErrorCode.ROOM_NOT_FOUND,
        detail: 'Room not found.',
      });
    }

    const rates = await this.prisma.creatorRates.findUnique({ where: { creatorId: room.creatorId } });
    // Creator's tips setting gates every send, so flipping it while live
    // takes effect immediately without touching running rooms.
    if (rates?.giftsEnabled === false) {
      throw new AppError({
        status: HttpStatus.FORBIDDEN,
        code: ErrorCode.TIPS_DISABLED,
        detail: 'This creator has disabled tips.',
      });
    }

    let price: number;
    let preset: TipAmountOption | null = null;
    // Hoisted out of the catalogue branch below so a catalogue gift's real
    // name and sticker reach the chat line and the celebration event. Before
    // this they were dropped and every catalogue gift announced itself as the
    // literal string "Tip" with no icon.
    let giftName: string | null = null;
    let giftIconUrl: string | null = null;
    if (amountTokens !== undefined) {
      if (giftId) {
        throw new AppError({
          status: HttpStatus.BAD_REQUEST,
          code: ErrorCode.VALIDATION_FAILED,
          detail: 'Send either a gift or a custom tip amount, not both.',
        });
      }
      preset = parseTipAmounts(rates?.customTipAmounts).find((t) => t.amountTokens === amountTokens) ?? null;
      if (!preset) {
        throw new AppError({
          status: HttpStatus.FORBIDDEN,
          code: ErrorCode.VALIDATION_FAILED,
          detail: 'This tip amount is not offered by the creator.',
        });
      }
      price = preset.amountTokens;
      // Custom tips billed off the amount itself; refId anchors the preset.
      giftId = null;
    } else {
      if (!giftId) {
        throw new AppError({
          status: HttpStatus.NOT_FOUND,
          code: ErrorCode.GIFT_NOT_FOUND,
          detail: 'Gift not found.',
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
      // The creator curates which admin-defined stickers are offered in their
      // room; an unset/null selection means every active one stays available.
      if (rates?.enabledGiftIds) {
        try {
          const selected = JSON.parse(rates.enabledGiftIds) as unknown;
          if (Array.isArray(selected) && !selected.includes(giftId)) {
            throw new AppError({
              status: HttpStatus.FORBIDDEN,
              code: ErrorCode.VALIDATION_FAILED,
              detail: 'This tip option is not offered by the creator.',
            });
          }
        } catch (e) {
          if (e instanceof AppError) throw e;
        }
      }
      price = gift.tokenPrice;
      giftName = gift.name;
      giftIconUrl = gift.iconUrl;
    }

    const key = `gift:${idempotencyKey}`;
    // Double-entry: the sender's debit and the creator's credit land in one
    // transaction, so tips are fully traceable on both sides of the ledger.
    const result = await this.ledger.transfer(senderId, room.creatorId, price, {
      reason: 'gift',
      refType: 'gift',
      refId: preset ? `custom:${price}` : giftId!,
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
          amountTokens: price,
          idempotencyKey: key,
        },
      });
      void record;

      const [sender, conversation] = await Promise.all([
        // The sender fields a room chat line needs — no email, since this
        // payload is broadcast to everyone in the room.
        this.prisma.user.findUnique({
          where: { id: senderId },
          select: {
            id: true,
            displayName: true,
            avatarUrl: true,
            role: true,
            status: true,
            createdAt: true,
          },
        }),
        room.type === 'public'
          ? this.prisma.conversation.findFirst({ where: { roomId, type: 'room' }, select: { id: true } })
          : null,
      ]);
      const giftInfo: {
        giftId: string | null;
        giftName: string;
        iconUrl: string | null;
        amountTokens: number;
        senderName: string;
      } = {
        giftId,
        giftName: preset?.label ?? giftName ?? 'Tip',
        iconUrl: preset?.iconUrl ?? giftIconUrl,
        amountTokens: price,
        senderName: sender?.displayName ?? 'someone',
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
            // Matches the shape the chat service replays from its backlog, so
            // a line looks the same whether it arrived live or on reconnect.
            sender: sender
              ? { ...sender, createdAt: sender.createdAt.toISOString() }
              : undefined,
            createdAt: message.createdAt.toISOString(),
          },
        });
      }

      this.events.emit(InternalEvent.GiftSent, {
        roomId,
        senderId,
        recipientId: room.creatorId,
        ...giftInfo,
      });
    } catch (err) {
      if (!(err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002')) {
        throw err;
      }
    }

    return { ok: true, balance: result.debit.balanceAfter };
  }
}
