import { Injectable, OnModuleInit } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { HttpStatus } from '@nestjs/common';
import type { PrivateSessionType } from '@friend-live/contracts';
import { PrismaService } from '../prisma/prisma.module';
import { MediaService } from '../media/media.service';
import { LedgerService } from '../wallet/ledger.service';
import { NotificationsService } from '../notifications/notifications.service';
import { PresenceService } from '../presence/presence.module';
import { LiveModeService } from '../live-mode/live-mode.service';
import { AppError } from '../common/app-error';
import { ErrorCode } from '../common/error-codes';
import { InternalEvent } from '../common/events';

interface RunningBilling {
  interval: NodeJS.Timeout;
  tickCount: number;
}

@Injectable()
export class SessionsService implements OnModuleInit {
  private readonly billing = new Map<string, RunningBilling>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly media: MediaService,
    private readonly ledger: LedgerService,
    private readonly notifications: NotificationsService,
    private readonly events: EventEmitter2,
    private readonly presence: PresenceService,
    private readonly liveMode: LiveModeService,
  ) {}

  async onModuleInit() {
    // The in-memory billing engine does not survive a restart. Finalize any
    // sessions left `in_progress` so they aren't billed silently or orphaned,
    // and return their creators' public streams to live.
    const orphaned = await this.prisma.privateSession.findMany({
      where: { status: 'in_progress' },
      select: { id: true, creatorId: true },
      take: 100,
    });
    for (const session of orphaned) {
      await this.prisma.privateSession.update({
        where: { id: session.id },
        data: { status: 'ended', endedAt: new Date() },
      });
      await this.media.closeRouter(session.id).catch(() => undefined);
      await this.liveMode.exitToPublic(session.creatorId, 'one_to_one');
    }
  }

  async request(viewerId: string, creatorId: string, type: PrivateSessionType) {
    if (viewerId === creatorId) {
      throw new AppError({
        status: HttpStatus.BAD_REQUEST,
        code: ErrorCode.CONFLICT,
        detail: 'You cannot start a session with yourself.',
      });
    }
    const rates = await this.prisma.creatorRates.findUnique({ where: { creatorId } });
    const rate = type === 'voice' ? (rates?.voiceRatePerMinTokens ?? 0) : (rates?.videoRatePerMinTokens ?? 0);
    if (rate <= 0) {
      throw new AppError({
        status: HttpStatus.BAD_REQUEST,
        code: ErrorCode.RATES_NOT_FOUND,
        detail: 'Creator has not set a rate for this session type.',
      });
    }

    const liveRoom = await this.prisma.room.findFirst({
      where: { creatorId, type: 'public', status: { in: ['live', 'paused'] } },
      select: { id: true },
    });
    if (!liveRoom) {
      throw new AppError({
        status: HttpStatus.BAD_REQUEST,
        code: ErrorCode.ROOM_NOT_LIVE,
        detail: 'Creator is not live right now.',
      });
    }

    const balance = await this.ledger.balance(viewerId);
    if (balance < rate) {
      throw new AppError({
        status: HttpStatus.PAYMENT_REQUIRED,
        code: ErrorCode.INSUFFICIENT_BALANCE,
        detail: 'Insufficient balance for this session rate.',
      });
    }

    const session = await this.prisma.privateSession.create({
      data: { creatorId, viewerId, type, ratePerMinTokens: rate, status: 'requested' },
    });

    await this.notifications.notify(creatorId, {
      type: 'action_required',
      title: 'New private session request',
      body: `A viewer requested a private ${type} session.`,
      data: { sessionId: session.id, type },
    });

    this.events.emit(InternalEvent.SessionRequested, { sessionId: session.id, creatorId, viewerId, type });
    return this.serialize(session);
  }

  async get(id: string) {
    const session = await this.prisma.privateSession.findUnique({ where: { id } });
    if (!session) {
      throw new AppError({
        status: HttpStatus.NOT_FOUND,
        code: ErrorCode.SESSION_NOT_FOUND,
        detail: 'Session not found.',
      });
    }
    const viewerBalance = await this.ledger.balance(session.viewerId);
    return { ...this.serialize(session), viewerBalance };
  }

  async list(userId: string) {
    const sessions = await this.prisma.privateSession.findMany({
      where: { OR: [{ creatorId: userId }, { viewerId: userId }] },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
    return sessions.map((s) => this.serialize(s));
  }

  async accept(creatorId: string, id: string) {
    const session = await this.prisma.privateSession.findUnique({ where: { id } });
    if (!session) {
      throw new AppError({
        status: HttpStatus.NOT_FOUND,
        code: ErrorCode.SESSION_NOT_FOUND,
        detail: 'Session not found.',
      });
    }
    if (session.creatorId !== creatorId) {
      throw new AppError({
        status: HttpStatus.FORBIDDEN,
        code: ErrorCode.SESSION_NOT_OWNER,
        detail: 'Only the creator can accept this session.',
      });
    }
    if (session.status !== 'requested') {
      throw new AppError({
        status: HttpStatus.CONFLICT,
        code: ErrorCode.SESSION_NOT_REQUESTED,
        detail: 'Session is not in a requestable state.',
      });
    }

    const viewerBalance = await this.ledger.balance(session.viewerId);
    if (viewerBalance < session.ratePerMinTokens) {
      throw new AppError({
        status: HttpStatus.PAYMENT_REQUIRED,
        code: ErrorCode.INSUFFICIENT_BALANCE,
        detail: 'Viewer no longer has enough balance for this session.',
      });
    }

    const currentStatus = await this.presence.getStatus(creatorId);
    // 'live' (public stream) and 'online' (available, no broadcast) are both
    // valid starting points — scheduled 1:1 calls start without a public room.
    if (currentStatus === 'private_group' || currentStatus === 'one_to_one') {
      throw new AppError({
        status: HttpStatus.CONFLICT,
        code: ErrorCode.CONFLICT,
        detail: `Cannot accept a session while you are in another mode (${currentStatus}).`,
      });
    }

    const mediasoupRoomId = id;
    await this.media.createRouter(mediasoupRoomId).catch(() => undefined);
    await this.prisma.privateSession.update({
      where: { id },
      data: { status: 'in_progress', startedAt: new Date(), mediasoupRoomId },
    });

    // Enter 1:1 mode: pause the public stream and reflect the new mode.
    await this.liveMode.enterPrivate(creatorId, 'one_to_one', id);

    this.startBilling(id, session.viewerId, session.ratePerMinTokens);
    // Emit the initial balance so both sides can render it immediately.
    this.events.emit(InternalEvent.SessionTick, {
      sessionId: id,
      creatorId,
      viewerId: session.viewerId,
      tokens: 0,
      balance: await this.ledger.balance(session.viewerId),
    });
    this.events.emit(InternalEvent.SessionAccepted, {
      sessionId: id,
      viewerId: session.viewerId,
      creatorId,
      type: session.type,
    });
    this.events.emit(InternalEvent.CreatorInCall, { creatorId, sessionId: id });
    await this.notifications.notify(session.viewerId, {
      type: 'activity',
      title: 'Session accepted',
      body: `Your private ${session.type} session is starting.`,
      data: { sessionId: id, type: session.type },
    });
    return this.get(id);
  }

  async decline(creatorId: string, id: string) {
    const session = await this.prisma.privateSession.findUnique({ where: { id } });
    if (!session) {
      throw new AppError({
        status: HttpStatus.NOT_FOUND,
        code: ErrorCode.SESSION_NOT_FOUND,
        detail: 'Session not found.',
      });
    }
    if (session.creatorId !== creatorId) {
      throw new AppError({
        status: HttpStatus.FORBIDDEN,
        code: ErrorCode.SESSION_NOT_OWNER,
        detail: 'Only the creator can decline this session.',
      });
    }
    const updated = await this.prisma.privateSession.update({
      where: { id },
      data: { status: 'declined' },
    });
    this.events.emit(InternalEvent.SessionDeclined, { sessionId: id, viewerId: session.viewerId, type: session.type });
    await this.notifications.notify(session.viewerId, {
      type: 'activity',
      title: 'Session declined',
      body: `Your private ${session.type} session request was declined.`,
      data: { sessionId: id },
    });
    return this.serialize(updated);
  }

  async cancel(viewerId: string, id: string) {
    const session = await this.prisma.privateSession.findUnique({ where: { id } });
    if (!session) {
      throw new AppError({
        status: HttpStatus.NOT_FOUND,
        code: ErrorCode.SESSION_NOT_FOUND,
        detail: 'Session not found.',
      });
    }
    if (session.viewerId !== viewerId) {
      throw new AppError({
        status: HttpStatus.FORBIDDEN,
        code: ErrorCode.SESSION_NOT_OWNER,
        detail: 'Only the requesting viewer can cancel this session.',
      });
    }
    if (session.status !== 'requested') {
      throw new AppError({
        status: HttpStatus.CONFLICT,
        code: ErrorCode.SESSION_NOT_REQUESTED,
        detail: 'Only pending requests can be cancelled.',
      });
    }
    const updated = await this.prisma.privateSession.update({
      where: { id },
      data: { status: 'cancelled' },
    });
    this.events.emit(InternalEvent.SessionCancelled, { sessionId: id, creatorId: session.creatorId });
    return this.serialize(updated);
  }

  async end(userId: string, id: string) {
    const session = await this.prisma.privateSession.findUnique({ where: { id } });
    if (!session) {
      throw new AppError({
        status: HttpStatus.NOT_FOUND,
        code: ErrorCode.SESSION_NOT_FOUND,
        detail: 'Session not found.',
      });
    }
    if (session.creatorId !== userId && session.viewerId !== userId) {
      throw new AppError({
        status: HttpStatus.FORBIDDEN,
        code: ErrorCode.SESSION_NOT_OWNER,
        detail: 'You are not a participant of this session.',
      });
    }
    if (session.status === 'ended' || session.status === 'declined' || session.status === 'cancelled') {
      return this.get(id);
    }

    const wasInProgress = session.status === 'in_progress';
    this.stopBilling(id);
    const endedAt = new Date();
    const durationSec = session.startedAt ? Math.max(1, Math.round((endedAt.getTime() - session.startedAt.getTime()) / 1000)) : 0;
    const ticks = await this.prisma.sessionBillingTick.aggregate({
      where: { sessionId: id },
      _sum: { tokens: true },
    });

    const updated = await this.prisma.privateSession.update({
      where: { id },
      data: {
        status: 'ended',
        endedAt,
        durationSec,
        totalTokens: ticks._sum.tokens ?? 0,
      },
    });
    await this.media.closeRouter(id).catch(() => undefined);
    // A scheduled 1:1 call that ran through this session is now complete.
    await this.prisma.scheduledCall.updateMany({
      where: { sessionId: id, status: 'live' },
      data: { status: 'completed' },
    });

    if (wasInProgress) {
      await this.liveMode.exitToPublic(session.creatorId, 'one_to_one');
    }

    this.events.emit(InternalEvent.SessionEnded, {
      sessionId: id,
      creatorId: session.creatorId,
      viewerId: session.viewerId,
    });
    if (wasInProgress) {
      this.events.emit(InternalEvent.CreatorCallEnded, { creatorId: session.creatorId });
    }
    return this.serialize(updated);
  }

  async reconnect(userId: string, id: string) {
    const session = await this.prisma.privateSession.findUnique({ where: { id } });
    if (!session) {
      throw new AppError({
        status: HttpStatus.NOT_FOUND,
        code: ErrorCode.SESSION_NOT_FOUND,
        detail: 'Session not found.',
      });
    }
    if (session.creatorId !== userId && session.viewerId !== userId) {
      throw new AppError({
        status: HttpStatus.FORBIDDEN,
        code: ErrorCode.SESSION_NOT_OWNER,
        detail: 'You are not a participant of this session.',
      });
    }
    const router = await this.media.createRouter(id).catch(() => undefined);
    return { ok: true, ...(router ? { routerRtpCapabilities: router.routerRtpCapabilities } : {}) };
  }

  // --- billing ---

  private startBilling(sessionId: string, viewerId: string, ratePerMinTokens: number) {
    const existing = this.billing.get(sessionId);
    if (existing) return;

    const state: RunningBilling = { tickCount: 0, interval: setInterval(() => undefined, 60000) };
    state.interval = setInterval(() => {
      void this.tick(sessionId, viewerId, ratePerMinTokens, state);
    }, 60000);
    this.billing.set(sessionId, state);
  }

  private stopBilling(sessionId: string) {
    const state = this.billing.get(sessionId);
    if (state) {
      clearInterval(state.interval);
      this.billing.delete(sessionId);
    }
  }

  private async tick(sessionId: string, viewerId: string, ratePerMinTokens: number, state: RunningBilling) {
    const session = await this.prisma.privateSession.findUnique({ where: { id: sessionId } });
    if (!session || session.status !== 'in_progress') {
      this.stopBilling(sessionId);
      return;
    }

    const balance = await this.ledger.balance(viewerId);
    if (balance < ratePerMinTokens) {
      // Credit finished — cut the call immediately.
      this.events.emit(InternalEvent.SessionLowBalance, {
        sessionId,
        viewerId,
        creatorId: session.creatorId,
        balance,
      });
      await this.end(viewerId, sessionId);
      return;
    }

    state.tickCount += 1;
    // Double-entry: each billing minute debits the viewer and credits the
    // creator in one transaction (both sides auditable, nothing lost).
    const { replayed } = await this.ledger.transfer(viewerId, session.creatorId, ratePerMinTokens, {
      reason: 'private_session',
      refType: 'session',
      refId: sessionId,
      idempotencyKey: `tick:${sessionId}:${state.tickCount}`,
    });
    if (!replayed) {
      await this.prisma.sessionBillingTick.create({
        data: { sessionId, tokens: ratePerMinTokens },
      });
    }
    this.events.emit(InternalEvent.SessionTick, {
      sessionId,
      creatorId: session.creatorId,
      viewerId,
      tokens: ratePerMinTokens * state.tickCount,
      balance: await this.ledger.balance(viewerId),
    });
  }

  private serialize(session: {
    id: string;
    creatorId: string;
    viewerId: string;
    type: string;
    status: string;
    ratePerMinTokens: number;
    startedAt: Date | null;
    endedAt: Date | null;
    durationSec: number;
    totalTokens: number;
    mediasoupRoomId: string | null;
    createdAt: Date;
  }) {
    return {
      id: session.id,
      creatorId: session.creatorId,
      viewerId: session.viewerId,
      type: session.type,
      status: session.status,
      ratePerMinTokens: session.ratePerMinTokens,
      startedAt: session.startedAt?.toISOString() ?? null,
      endedAt: session.endedAt?.toISOString() ?? null,
      durationSec: session.durationSec,
      totalTokens: session.totalTokens,
      mediasoupRoomId: session.mediasoupRoomId,
      createdAt: session.createdAt.toISOString(),
    };
  }
}
