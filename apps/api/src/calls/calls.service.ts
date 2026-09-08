import { Injectable, HttpStatus, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import type { CallKind, CallMode } from '@friend-live/contracts';
import { PrismaService } from '../prisma/prisma.module';
import { MediaService } from '../media/media.service';
import { LedgerService } from '../wallet/ledger.service';
import { NotificationsService } from '../notifications/notifications.service';
import { SessionsService } from '../sessions/sessions.service';
import { LiveModeService } from '../live-mode/live-mode.service';
import { PresenceService } from '../presence/presence.module';
import { RedisService } from '../redis/redis.module';
import { AppError } from '../common/app-error';
import { ErrorCode } from '../common/error-codes';
import { InternalEvent } from '../common/events';

interface CreateCallInput {
  mode: CallMode;
  kind: CallKind;
  title: string;
  pricePerMinTokens?: number;
  entryTokens?: number;
  durationMin?: number;
  maxSeats?: number;
  scheduledAt: string;
}

interface UpdateCallInput {
  title?: string;
  scheduledAt?: string;
  durationMin?: number;
}

type CallBookingRow = {
  id: string;
  callId: string;
  viewerId: string;
  status: string;
  tokensPaid: number;
  chargeSeq: number;
  createdAt: Date;
};

const ACTIVE_BOOKING = ['booked', 'joined'] as const;

@Injectable()
export class CallsService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(CallsService.name);
  private sweep?: NodeJS.Timeout;

  constructor(
    private readonly prisma: PrismaService,
    private readonly media: MediaService,
    private readonly ledger: LedgerService,
    private readonly notifications: NotificationsService,
    private readonly sessions: SessionsService,
    private readonly liveMode: LiveModeService,
    private readonly presence: PresenceService,
    private readonly redis: RedisService,
    private readonly events: EventEmitter2,
  ) {}

  onModuleInit() {
    this.sweep = setInterval(() => {
      void this.reconcileOrphans();
    }, 60_000);
  }

  onModuleDestroy() {
    if (this.sweep) clearInterval(this.sweep);
  }

  /** Creator's own slots, newest first. */
  async listForCreator(creatorId: string) {
    const calls = await this.prisma.scheduledCall.findMany({
      where: { creatorId },
      orderBy: { scheduledAt: 'desc' },
      take: 50,
      include: { _count: { select: { bookings: { where: { status: { in: [...ACTIVE_BOOKING] } } } } } },
    });
    return calls.map((c) => this.serialize(c, c._count.bookings));
  }

  /** Public list for a creator profile, annotated for the requesting viewer. */
  async listForViewer(creatorId: string, viewerId?: string) {
    const calls = await this.prisma.scheduledCall.findMany({
      where: { creatorId, status: { in: ['scheduled', 'live'] } },
      orderBy: { scheduledAt: 'asc' },
      take: 20,
      include: {
        _count: { select: { bookings: { where: { status: { in: [...ACTIVE_BOOKING] } } } } },
        bookings: viewerId ? { where: { viewerId, status: { in: [...ACTIVE_BOOKING] } } } : false,
      },
    });
    return calls.map((c) =>
      this.serialize(
        c,
        c._count.bookings,
        Array.isArray(c.bookings) && c.bookings[0]
          ? { id: c.bookings[0].id, status: c.bookings[0].status }
          : null,
      ),
    );
  }

  async create(creatorId: string, input: CreateCallInput) {
    await this.assertCreator(creatorId);
    const scheduledAt = new Date(input.scheduledAt);
    if (Number.isNaN(scheduledAt.getTime()) || scheduledAt.getTime() < Date.now() - 60_000) {
      throw new AppError({
        status: HttpStatus.BAD_REQUEST,
        code: ErrorCode.VALIDATION_FAILED,
        detail: 'Scheduled time must be in the future.',
      });
    }

    const isGroup = input.mode === 'group';
    const maxSeats = isGroup ? Math.max(2, Math.min(input.maxSeats ?? 10, 100)) : 1;
    const entryTokens = isGroup ? Math.max(0, Math.floor(input.entryTokens ?? 0)) : 0;
    const pricePerMinTokens = isGroup ? 0 : Math.max(1, Math.floor(input.pricePerMinTokens ?? 0));
    if (!isGroup && pricePerMinTokens < 1) {
      throw new AppError({
        status: HttpStatus.BAD_REQUEST,
        code: ErrorCode.VALIDATION_FAILED,
        detail: 'Set a per-minute price for a 1:1 call slot.',
      });
    }

    const call = await this.prisma.scheduledCall.create({
      data: {
        creatorId,
        mode: input.mode,
        kind: isGroup ? 'video' : input.kind,
        title: input.title.trim(),
        pricePerMinTokens,
        entryTokens,
        durationMin: Math.max(5, Math.min(input.durationMin ?? 15, 240)),
        maxSeats,
        scheduledAt,
      },
    });
    return this.serialize(call);
  }

  /** Reschedule/rename, or cancel (refunds every paid booking). */
  async update(creatorId: string, callId: string, input: UpdateCallInput & { cancel?: boolean }) {
    const call = await this.prisma.scheduledCall.findUnique({ where: { id: callId } });
    if (!call) {
      throw new AppError({ status: HttpStatus.NOT_FOUND, code: ErrorCode.NOT_FOUND, detail: 'Call slot not found.' });
    }
    if (call.creatorId !== creatorId) {
      throw new AppError({ status: HttpStatus.FORBIDDEN, code: ErrorCode.FORBIDDEN, detail: 'Not your call slot.' });
    }
    if (input.cancel) {
      return this.cancel(creatorId, callId);
    }
    if (call.status !== 'scheduled') {
      throw new AppError({ status: HttpStatus.CONFLICT, code: ErrorCode.CONFLICT, detail: 'Only scheduled slots can be edited.' });
    }
    const data: Record<string, unknown> = {};
    if (input.title?.trim()) data.title = input.title.trim();
    if (input.scheduledAt) {
      const at = new Date(input.scheduledAt);
      if (Number.isNaN(at.getTime()) || at.getTime() < Date.now() - 60_000) {
        throw new AppError({ status: HttpStatus.BAD_REQUEST, code: ErrorCode.VALIDATION_FAILED, detail: 'Scheduled time must be in the future.' });
      }
      data.scheduledAt = at;
    }
    if (input.durationMin) data.durationMin = Math.max(5, Math.min(input.durationMin, 240));
    const updated = await this.prisma.scheduledCall.update({ where: { id: callId }, data });
    return this.serialize(updated);
  }

  /**
   * Cancel a slot: complete the booking lifecycle with idempotent refunds.
   * Each booking refunds against its own charge sequence, so a viewer who
   * booked → cancelled → re-booked is refunded for every charge they made.
   */
  async cancel(creatorId: string, callId: string) {
    const call = await this.prisma.scheduledCall.findUnique({
      where: { id: callId },
      include: { bookings: { where: { status: { in: [...ACTIVE_BOOKING] } } } },
    });
    if (!call) {
      throw new AppError({ status: HttpStatus.NOT_FOUND, code: ErrorCode.NOT_FOUND, detail: 'Call slot not found.' });
    }
    if (call.creatorId !== creatorId) {
      throw new AppError({ status: HttpStatus.FORBIDDEN, code: ErrorCode.FORBIDDEN, detail: 'Not your call slot.' });
    }
    if (call.status === 'cancelled' || call.status === 'completed') {
      return this.serialize(call);
    }

    const updated = await this.prisma.scheduledCall.update({
      where: { id: callId, status: { in: ['scheduled', 'live'] } },
      data: { status: 'cancelled' },
    });

    for (const booking of call.bookings) {
      await this.refundBooking(booking);
      await this.notifications.notify(booking.viewerId, {
        type: 'activity',
        title: 'Scheduled call cancelled',
        body: booking.tokensPaid > 0 ? 'Your booking was refunded in full.' : 'The creator cancelled the call slot.',
        data: { callId },
      });
    }
    return this.serialize(updated);
  }

  /** Viewer books a seat. Group entry tokens are debited up front. */
  async book(viewerId: string, callId: string) {
    // Seat control is serialized per call so the last seat can't be sold twice.
    const unlocked = await this.redis.client.set(`lock:call-book:${callId}`, '1', 'EX', 10, 'NX');
    if (unlocked !== 'OK') {
      throw new AppError({ status: HttpStatus.CONFLICT, code: ErrorCode.CONFLICT, detail: 'Booking is being processed, try again.' });
    }
    try {
      const call = await this.prisma.scheduledCall.findUnique({
        where: { id: callId },
        include: { _count: { select: { bookings: { where: { status: { in: [...ACTIVE_BOOKING] } } } } } },
      });
      if (!call) {
        throw new AppError({ status: HttpStatus.NOT_FOUND, code: ErrorCode.NOT_FOUND, detail: 'Call slot not found.' });
      }
      if (call.creatorId === viewerId) {
        throw new AppError({ status: HttpStatus.BAD_REQUEST, code: ErrorCode.VALIDATION_FAILED, detail: 'You cannot book your own call.' });
      }
      if (call.status !== 'scheduled') {
        throw new AppError({ status: HttpStatus.CONFLICT, code: ErrorCode.CONFLICT, detail: 'This call is no longer bookable.' });
      }

      const existing = await this.prisma.callBooking.findUnique({
        where: { callId_viewerId: { callId, viewerId } },
      });
      if (existing && (existing.status === 'booked' || existing.status === 'joined')) {
        return this.serializeBooking(existing);
      }
      if (call._count.bookings >= call.maxSeats) {
        throw new AppError({ status: HttpStatus.CONFLICT, code: ErrorCode.ROOM_FULL, detail: 'This call is fully booked.' });
      }

      // Group seats prepay the entry; 1:1 reservations are free and billed
      // per-minute by the session engine once the call starts. A re-book
      // after a refund charges against a fresh sequence so every payment —
      // and therefore every refund — stays independently idempotent.
      const chargeSeq = (existing?.chargeSeq ?? 0) + 1;
      const chargeKey = `call:${callId}:book:${viewerId}:${chargeSeq}`;
      let tokensPaid = 0;
      if (call.mode === 'group' && call.entryTokens > 0) {
        await this.ledger.debit(viewerId, call.entryTokens, {
          reason: 'group_room',
          refType: 'call',
          refId: callId,
          idempotencyKey: chargeKey,
        });
        tokensPaid = call.entryTokens;
      }

      const data = {
        status: 'booked' as const,
        tokensPaid,
        chargeSeq,
      };
      const booking = existing
        ? await this.prisma.callBooking.update({ where: { id: existing.id }, data })
        : await this.prisma.callBooking.create({ data: { callId, viewerId, ...data } });

      await this.notifications.notify(call.creatorId, {
        type: 'activity',
        title: 'New call booking',
        body: `A viewer booked your scheduled call "${call.title}".`,
        data: { callId },
      });
      return this.serializeBooking(booking);
    } finally {
      await this.redis.client.del(`lock:call-book:${callId}`).catch(() => undefined);
    }
  }

  /** Viewer releases a seat; paid entries are refunded. */
  async unbook(viewerId: string, callId: string) {
    const booking = await this.prisma.callBooking.findUnique({ where: { callId_viewerId: { callId, viewerId } } });
    if (!booking || booking.status === 'cancelled' || booking.status === 'refunded') {
      return { ok: true };
    }
    await this.refundBooking(booking);
    return { ok: true };
  }

  private async refundBooking(booking: CallBookingRow) {
    if (booking.tokensPaid > 0) {
      await this.ledger
        .credit(booking.viewerId, booking.tokensPaid, {
          reason: 'refund',
          refType: 'call',
          refId: booking.callId,
          idempotencyKey: `call:${booking.callId}:refund:${booking.viewerId}:${booking.chargeSeq}`,
        })
        .catch((e) => this.logger.error(`Refund failed for booking ${booking.id}: ${(e as Error).message}`));
    }
    await this.prisma.callBooking.update({
      where: { id: booking.id },
      data: { status: booking.tokensPaid > 0 ? 'refunded' : 'cancelled' },
    });
  }

  /** Creator starts the call at (or around) the scheduled time. */
  async start(creatorId: string, callId: string) {
    const call = await this.prisma.scheduledCall.findUnique({
      where: { id: callId },
      include: { bookings: { where: { status: { in: [...ACTIVE_BOOKING] } } } },
    });
    if (!call) {
      throw new AppError({ status: HttpStatus.NOT_FOUND, code: ErrorCode.NOT_FOUND, detail: 'Call slot not found.' });
    }
    if (call.creatorId !== creatorId) {
      throw new AppError({ status: HttpStatus.FORBIDDEN, code: ErrorCode.FORBIDDEN, detail: 'Not your call slot.' });
    }
    if (call.status === 'live') {
      return this.serialize(call);
    }
    if (call.status !== 'scheduled') {
      throw new AppError({ status: HttpStatus.CONFLICT, code: ErrorCode.CONFLICT, detail: 'This call can no longer start.' });
    }
    if (call.bookings.length === 0) {
      throw new AppError({ status: HttpStatus.CONFLICT, code: ErrorCode.CONFLICT, detail: 'No viewer has booked this call yet.' });
    }

    if (call.mode === 'one_to_one') {
      const booking = call.bookings[0]!;
      const session = await this.prisma.privateSession.create({
        data: {
          creatorId,
          viewerId: booking.viewerId,
          type: call.kind,
          ratePerMinTokens: call.pricePerMinTokens,
          status: 'requested',
        },
      });
      // The standard accept path builds the media room, flips presence,
      // starts per-minute billing and notifies the viewer.
      await this.sessions.accept(creatorId, session.id);
      const updated = await this.prisma.scheduledCall.update({
        where: { id: callId },
        data: { status: 'live', sessionId: session.id },
      });
      return this.serialize(updated);
    }

    // Group call: a standalone room; booked viewers are admitted free via
    // their booking (see access checks), chat included.
    const room = await this.prisma.room.create({
      data: {
        creatorId,
        type: 'private_group',
        title: call.title,
        status: 'live',
        startedAt: new Date(),
        priceTokens: 0,
        participantLimit: call.maxSeats + 1,
      },
    });
    await this.prisma.conversation.create({ data: { type: 'room', roomId: room.id } });
    await this.media.createRouter(room.id).catch(() => undefined);
    await this.liveMode.enterPrivate(creatorId, 'private_group', room.id);
    const updated = await this.prisma.scheduledCall.update({
      where: { id: callId },
      data: { status: 'live', roomId: room.id },
    });
    await this.prisma.callBooking.updateMany({
      where: { callId, status: 'booked' },
      data: { status: 'joined' },
    });
    for (const booking of call.bookings) {
      await this.notifications.notify(booking.viewerId, {
        type: 'activity',
        title: 'Your scheduled call is starting',
        body: `"${call.title}" is live — join now.`,
        data: { callId, roomId: room.id },
      });
    }
    return this.serialize(updated);
  }

  /** Creator ends a live call (1:1 calls end through the session engine). */
  async end(creatorId: string, callId: string) {
    const call = await this.prisma.scheduledCall.findUnique({ where: { id: callId } });
    if (!call) {
      throw new AppError({ status: HttpStatus.NOT_FOUND, code: ErrorCode.NOT_FOUND, detail: 'Call slot not found.' });
    }
    if (call.creatorId !== creatorId) {
      throw new AppError({ status: HttpStatus.FORBIDDEN, code: ErrorCode.FORBIDDEN, detail: 'Not your call slot.' });
    }
    if (call.status !== 'live') return this.serialize(call);

    if (call.mode === 'one_to_one' && call.sessionId) {
      await this.sessions.end(creatorId, call.sessionId);
      return this.serialize(await this.prisma.scheduledCall.update({ where: { id: callId }, data: { status: 'completed' } }));
    }

    if (call.roomId) {
      await this.teardownGroupRoom(call.roomId);
      await this.liveMode.exitToPublic(creatorId, 'private_group');
    }
    return this.serialize(
      await this.prisma.scheduledCall.update({ where: { id: callId }, data: { status: 'completed' } }),
    );
  }

  /** Viewer joins a live call; returns where to navigate. */
  async join(viewerId: string, callId: string) {
    const call = await this.prisma.scheduledCall.findUnique({ where: { id: callId } });
    if (!call) {
      throw new AppError({ status: HttpStatus.NOT_FOUND, code: ErrorCode.NOT_FOUND, detail: 'Call slot not found.' });
    }
    if (call.status !== 'live') {
      throw new AppError({ status: HttpStatus.CONFLICT, code: ErrorCode.CONFLICT, detail: 'This call is not live yet.' });
    }
    const booking = await this.prisma.callBooking.findUnique({ where: { callId_viewerId: { callId, viewerId } } });
    if (!booking || (booking.status !== 'booked' && booking.status !== 'joined')) {
      throw new AppError({ status: HttpStatus.FORBIDDEN, code: ErrorCode.FORBIDDEN, detail: 'Book this call before joining.' });
    }
    await this.prisma.callBooking.update({ where: { id: booking.id }, data: { status: 'joined' } });
    return {
      mode: call.mode,
      kind: call.mode === 'one_to_one' ? call.kind : 'video',
      sessionId: call.sessionId,
      roomId: call.roomId,
    };
  }

  /**
   * Sweep live group-call rooms whose creator vanished (crash mid-call):
   * if the creator is no longer in the group mode, tear the room down.
   */
  async reconcileOrphans() {
    const locked = await this.redis.client.set('lock:calls-reconcile', '1', 'EX', 25, 'NX');
    if (locked !== 'OK') return;
    try {
      const liveCalls = await this.prisma.scheduledCall.findMany({
        where: { status: 'live', mode: 'group', roomId: { not: null } },
        select: { id: true, creatorId: true, roomId: true },
        take: 50,
      });
      for (const call of liveCalls) {
        const status = await this.presence.getStatus(call.creatorId);
        if (status !== 'private_group' && call.roomId) {
          await this.teardownGroupRoom(call.roomId);
          await this.prisma.scheduledCall.update({ where: { id: call.id }, data: { status: 'completed' } });
        }
      }
    } catch (e) {
      this.logger.warn(`calls reconcile failed: ${(e as Error).message}`);
    }
  }

  private async teardownGroupRoom(roomId: string) {
    const updated = await this.prisma.room.updateMany({
      where: { id: roomId, status: { in: ['live', 'paused'] } },
      data: { status: 'ended', endedAt: new Date(), currentParticipants: 0 },
    });
    if (updated.count === 0) return;
    await this.prisma.roomParticipant.updateMany({
      where: { roomId, leftAt: null },
      data: { leftAt: new Date() },
    });
    await this.media.closeRouter(roomId).catch(() => undefined);
    await this.redis.client.del(`room:${roomId}:viewers`);
    this.events.emit(InternalEvent.StreamEnded, { roomId });
  }

  private async assertCreator(userId: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId }, select: { role: true } });
    if (user?.role !== 'creator') {
      throw new AppError({ status: HttpStatus.FORBIDDEN, code: ErrorCode.FORBIDDEN, detail: 'Only creators can manage call slots.' });
    }
  }

  private serializeBooking(booking: {
    id: string;
    callId: string;
    viewerId: string;
    status: string;
    tokensPaid: number;
    createdAt: Date;
  }) {
    return {
      id: booking.id,
      callId: booking.callId,
      viewerId: booking.viewerId,
      status: booking.status,
      tokensPaid: booking.tokensPaid,
      createdAt: booking.createdAt.toISOString(),
    };
  }

  private serialize(
    call: {
      id: string;
      creatorId: string;
      mode: string;
      kind: string;
      title: string;
      pricePerMinTokens: number;
      entryTokens: number;
      durationMin: number;
      maxSeats: number;
      scheduledAt: Date;
      status: string;
      sessionId: string | null;
      roomId: string | null;
      createdAt: Date;
    },
    bookedSeats?: number,
    myBooking?: { id: string; status: string } | null,
  ) {
    return {
      id: call.id,
      creatorId: call.creatorId,
      mode: call.mode,
      kind: call.kind,
      title: call.title,
      pricePerMinTokens: call.pricePerMinTokens,
      entryTokens: call.entryTokens,
      durationMin: call.durationMin,
      maxSeats: call.maxSeats,
      scheduledAt: call.scheduledAt.toISOString(),
      status: call.status,
      sessionId: call.sessionId,
      roomId: call.roomId,
      ...(bookedSeats !== undefined ? { bookedSeats } : {}),
      ...(myBooking !== undefined ? { myBooking } : {}),
      createdAt: call.createdAt.toISOString(),
    };
  }
}
