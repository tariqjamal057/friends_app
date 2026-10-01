import {
  ConnectedSocket,
  MessageBody,
  OnGatewayConnection,
  OnGatewayDisconnect,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';
import { JwtService } from '@nestjs/jwt';
import { OnEvent } from '@nestjs/event-emitter';
import type { CreatorStatus, MessageKind, ModerationActionType } from '@friend-live/contracts';
import { MediaService } from '../media/media.service';
import { BotsService, renderWelcome } from '../bots/bots.service';
import { ChatService } from '../chat/chat.service';
import { GiftsService } from '../gifts/gifts.service';
import { PrismaService } from '../prisma/prisma.module';
import { PresenceService } from '../presence/presence.module';
import { ReportsService } from '../reports/reports.service';
import { StreamsService } from '../streams/streams.service';
import { InternalEvent } from '../common/events';
import type { JwtPayload } from '../auth/auth.types';

interface AuthedSocket extends Socket {
  data: { userId: string; role: string; roomId?: string };
}

@WebSocketGateway({
  cors: {
    origin: (process.env.CORS_ORIGINS ?? 'http://localhost:5173').split(','),
    credentials: true,
  },
})
export class EventsGateway implements OnGatewayConnection, OnGatewayDisconnect {
  @WebSocketServer()
  server: Server;

  constructor(
    private readonly jwt: JwtService,
    private readonly media: MediaService,
    private readonly chat: ChatService,
    private readonly gifts: GiftsService,
    private readonly prisma: PrismaService,
    private readonly presence: PresenceService,
    private readonly reports: ReportsService,
    private readonly streams: StreamsService,
    private readonly bots: BotsService,
  ) {}

  async handleConnection(client: AuthedSocket) {
    try {
      const token = (client.handshake.auth?.token as string | undefined) ?? '';
      const payload = await this.jwt.verifyAsync<JwtPayload>(token);
      if (payload.type !== 'access') throw new Error('not access');
      client.data.userId = payload.sub;
      client.data.role = payload.role;
      client.join(`user:${payload.sub}`);
      // Discovery channel: every client hears stream:started/ended so live
      // grids update without a refetch.
      client.join('discovery');
    } catch {
      client.disconnect(true);
    }
  }

  async handleDisconnect(client: AuthedSocket) {
    const roomId = client.data?.roomId;
    if (roomId) {
      client.data.roomId = undefined;
      await this.broadcastViewerCount(roomId);
    }
  }

  @SubscribeMessage('stream:join')
  async onJoin(
    @ConnectedSocket() client: AuthedSocket,
    @MessageBody() body: { roomId: string; since?: string; chatOnly?: boolean },
  ) {
    const { roomId } = body;
    if (!(await this.canAccessRoom(client.data.userId, roomId))) return this.err('unauthorized');

    client.join(`room:${roomId}`);
    // Chat-only membership (e.g. keeping the public conversation alive while
    // the creator is in a 1:1 call): must NOT count toward the room's viewer
    // total or replay producers.
    if (body.chatOnly) {
      try {
        const conversation = await this.chat.conversationForRoom(roomId);
        const backlog = body.since
          ? await this.chat.getMessagesSince(conversation.id, body.since)
          : await this.chat.getMessages(conversation.id);
        client.emit('chat:backlog', { roomId, items: backlog.items });
      } catch {
        // no conversation for this room — ignore
      }
      return { ok: true, data: { chatOnly: true } };
    }
    client.data.roomId = roomId;

    // Atomic state snapshot so clients hydrate once instead of racing
    // piecemeal events (paused/mode/viewer-count arrive as one truth).
    const [producers, room] = await Promise.all([
      this.media.listProducers(roomId).catch(() => [] as { producerId: string; kind: string }[]),
      this.prisma.room.findUnique({
        where: { id: roomId },
        select: { status: true, creatorId: true, type: true },
      }),
    ]);
    const creatorStatus = room?.creatorId ? await this.presence.getStatus(room.creatorId) : null;
    const viewerCount = await this.recountViewers(roomId);

    // Chat is room-scoped; 1:1 sessions use the session id as the media room
    // and have no conversation, so skip backlog replay there. A `since`
    // cursor replays only what the client missed (reconnect-safe).
    try {
      const conversation = await this.chat.conversationForRoom(roomId);
      const backlog = body.since
        ? await this.chat.getMessagesSince(conversation.id, body.since)
        : await this.chat.getMessages(conversation.id);
      client.emit('chat:backlog', { roomId, items: backlog.items });

      // Replay the current pinned message so late joiners see the banner.
      const pin = await this.prisma.pinnedMessage.findFirst({
        where: { roomId },
        orderBy: { createdAt: 'desc' },
      });
      if (pin) {
        const message = await this.prisma.message.findUnique({
          where: { id: pin.messageId },
          select: { id: true, conversationId: true, senderId: true, kind: true, content: true, status: true, moderatedReason: true, createdAt: true },
        });
        if (message) {
          client.emit('chat:pinned', { roomId, message: { ...message, createdAt: message.createdAt.toISOString() } });
        }
      }

      // Welcome bot: greet the joiner in the room's own history, as the
      // creator, so it reads like something they wrote rather than a system
      // banner. Runs AFTER the backlog so the greeting is the last line the
      // viewer sees, and only for real (non chat-only) joiners.
      if (room?.creatorId && room.creatorId !== client.data.userId) {
        await this.greetJoiner(client, roomId, room.creatorId, conversation.id);
      }
    } catch {
      // no conversation for this room — ignore
    }

    // Replay existing producers so viewers joining mid-stream can consume —
    // except in the creator's PUBLIC room while they are inside a private
    // engagement: the joiner is not entitled to any media (status only).
    // Group rooms and 1:1 session media rooms are access-gated upstream
    // (purchase / participant) and replay normally.
    const publicWhilePrivate =
      Boolean(room) &&
      room!.type === 'public' &&
      (creatorStatus === 'private_group' || creatorStatus === 'one_to_one');
    if (!publicWhilePrivate || (this.isStaffOrCreator(client.data.userId, client.data.role, room!.creatorId))) {
      for (const p of producers) {
        client.emit('rtc:newProducer', { roomId, producerId: p.producerId, kind: p.kind });
      }
    }

    this.server.to(`room:${roomId}`).emit('stream:viewer-count', { roomId, count: viewerCount });

    // Who is speaking in the room, so a creator's chat can tint bubbles by
    // role. The joining client gets it in the ack; everyone already in the
    // room gets it pushed, because a creator's role map would otherwise stay
    // frozen at the moment they went live and never pick up the viewers who
    // arrive afterwards.
    const participants = room?.creatorId
      ? await this.bots.rolesFor(room.creatorId, roomId, await this.viewerIds(roomId))
      : {};
    if (Object.keys(participants).length > 0) {
      this.server.to(`room:${roomId}`).emit('stream:participants', { roomId, participants });
    }

    return {
      ok: true,
      data: {
        roomStatus: room?.status ?? null,
        creatorStatus,
        viewerCount,
        participants,
      },
    };
  }

  /**
   * Emit the welcome bot's greeting for a joining viewer, if the creator
   * enabled it and a rule targets them. Best-effort: a bot failure must
   * never block the join, so every error is swallowed here.
   */
  private async greetJoiner(
    client: AuthedSocket,
    roomId: string,
    creatorId: string,
    conversationId: string,
  ) {
    try {
      const viewerId = client.data.userId;
      const [follower, membership, participant, balance] = await Promise.all([
        this.prisma.follow.findUnique({
          where: { followerId_creatorId: { followerId: viewerId, creatorId } },
          select: { creatorId: true },
        }),
        this.prisma.membership.findFirst({
          where: { userId: viewerId, plan: { creatorId }, status: 'active' },
          select: { plan: { select: { name: true } } },
          orderBy: { createdAt: 'asc' },
        }),
        this.prisma.roomParticipant.findUnique({
          where: { roomId_userId: { roomId, userId: viewerId } },
          select: { role: true },
        }),
        this.prisma.tokenLedger.findFirst({
          where: { userId: viewerId, direction: 'credit' },
          select: { balanceAfter: true },
          orderBy: { createdAt: 'desc' },
        }),
      ]);
      const template = await this.bots.welcomeFor(creatorId, viewerId, {
        hasMembership: Boolean(membership),
        isFollower: Boolean(follower),
        isModerator: participant?.role === 'moderator',
        hasTokens: (balance?.balanceAfter ?? 0) > 0,
        topPlanName: membership?.plan.name ?? null,
      });
      if (!template) return;
      const viewer = await this.prisma.user.findUnique({
        where: { id: viewerId },
        select: { displayName: true },
      });
      const message = await this.chat.sendMessage(
        conversationId,
        creatorId,
        renderWelcome(template, viewer?.displayName ?? 'friend'),
        'text',
        roomId,
      );
      client.emit('chat:bot-message', { roomId, message, forUserId: viewerId });
    } catch {
      // A greeting is a nicety; never let it break the join handshake.
    }
  }

  /** Current socket-backed members of a room, for the role map. */
  private async viewerIds(roomId: string): Promise<string[]> {
    const sockets = await this.server.in(`room:${roomId}`).fetchSockets();
    return sockets
      .map((s) => (s.data as { userId?: string }).userId)
      .filter((id): id is string => Boolean(id));
  }
  @SubscribeMessage('stream:leave')
  async onLeave(@ConnectedSocket() client: AuthedSocket, @MessageBody() body: { roomId: string }) {    const { roomId } = body;
    client.leave(`room:${roomId}`);
    client.data.roomId = undefined;
    await this.broadcastViewerCount(roomId);
    return { ok: true };
  }

  @SubscribeMessage('presence:join')
  async onPresenceJoin(
    @ConnectedSocket() client: AuthedSocket,
    @MessageBody() body: { creatorIds: string[] },
  ) {    if (!client.data.userId) return { ok: false, error: 'unauthorized' };
    const ids = (body.creatorIds ?? []).filter(Boolean);
    for (const id of ids) {
      client.join(`creator:${id}`);
    }
    // Bootstrap: return each creator's CURRENT status so late-mounting grid
    // cards render the right badge immediately instead of a wrong "LIVE"
    // until the next status change.
    const statuses = await this.presence.getManyStatuses(ids);
    return { ok: true, data: { statuses } };
  }

  @SubscribeMessage('presence:heartbeat')
  async onPresenceHeartbeat(@ConnectedSocket() client: AuthedSocket) {
    if (!client.data.userId) return { ok: false, error: 'unauthorized' };
    await this.presence.heartbeat(client.data.userId);
    return { ok: true };
  }

  @SubscribeMessage('chat:send')
  async onChat(
    @ConnectedSocket() client: AuthedSocket,
    @MessageBody() body: { roomId: string; content: string; kind?: MessageKind },
  ) {
    if (!this.hasRoom(client, body.roomId)) return { ok: false, error: 'unauthorized' };

    // Moderation enforcement (Redis-first): banned users and room mutes.
    if (await this.reports.isBanned(client.data.userId)) {
      return { ok: false, error: 'moderated' };
    }
    if (await this.reports.isMutedInRoom(body.roomId, client.data.userId)) {
      return { ok: false, error: 'muted' };
    }

    // Creator word filters for their own rooms / session threads.
    let content = body.content;
    try {
      const room = await this.prisma.room.findUnique({
        where: { id: body.roomId },
        select: { creatorId: true, creator: { select: { creatorProfile: { select: { wordFilters: true } } } } },
      });
      if (room) {
        const filters = room.creator?.creatorProfile?.wordFilters ?? [];
        content = this.applyWordFilters(content, filters);
        const conversation = await this.chat.conversationForRoom(body.roomId);
        await this.chat.sendMessage(conversation.id, client.data.userId, content, body.kind, body.roomId);
        return { ok: true };
      }
    } catch {
      // room chat unavailable — fall through to the session branch
    }

    // Not a room id: treat it as a 1:1 session's chat room (`session:join`)
    // and route the message into the session conversation.
    if (!(await this.canAccessRoom(client.data.userId, body.roomId))) {
      return { ok: false, error: 'unauthorized' };
    }
    const session = await this.prisma.privateSession.findUnique({
      where: { id: body.roomId },
      select: { creator: { select: { creatorProfile: { select: { wordFilters: true } } } } },
    });
    if (!session) return { ok: false, error: 'not_found' };
    content = this.applyWordFilters(content, session.creator?.creatorProfile?.wordFilters ?? []);
    const sessionConversation = await this.chat.conversationForSession(body.roomId);
    const sessionMessage = await this.chat.sendMessage(
      sessionConversation.id,
      client.data.userId,
      content,
      body.kind ?? 'text',
    );
    this.server
      .to(`session:${body.roomId}`)
      .emit('chat:message', { roomId: body.roomId, message: sessionMessage });
    return { ok: true };
  }

  /** Replace every configured word with `***` (case-insensitive, safe regex). */
  private applyWordFilters(content: string, filters: string[]): string {
    if (filters.length === 0) return content;
    const pattern = new RegExp(
      `(${filters.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})`,
      'gi',
    );
    return pattern.test(content) ? content.replace(pattern, '***') : content;
  }

  /**
   * Chat join for a 1:1 session room (`session:${id}`). Participants can
   * then chat:send toward the session id; the public room can accompany the
   * call via `stream:join` with chatOnly.
   */
  @SubscribeMessage('session:join')
  async onSessionJoin(
    @ConnectedSocket() client: AuthedSocket,
    @MessageBody() body: { sessionId: string; since?: string },
  ) {
    if (!this.hasRoom(client, body.sessionId)) return { ok: false, error: 'unauthorized' };
    if (!(await this.canAccessRoom(client.data.userId, body.sessionId))) {
      return this.err('unauthorized');
    }
    client.join(`session:${body.sessionId}`);
    try {
      const conversation = await this.chat.conversationForSession(body.sessionId);
      const backlog = body.since
        ? await this.chat.getMessagesSince(conversation.id, body.since)
        : await this.chat.getMessages(conversation.id);
      client.emit('chat:backlog', { roomId: body.sessionId, items: backlog.items });
    } catch {
      // conversation creation raced/failed — chat stays empty rather than erroring
    }
    return { ok: true };
  }

  @SubscribeMessage('moderation:action')
  async onModerationAction(
    @ConnectedSocket() client: AuthedSocket,
    @MessageBody() body: {
      roomId: string;
      targetUserId: string;
      action: ModerationActionType;
      durationSec?: number;
      reason?: string;
    },
  ) {
    if (!this.hasRoom(client, body.roomId)) return { ok: false, error: 'unauthorized' };
    const room = await this.prisma.room.findUnique({
      where: { id: body.roomId },
      select: { creatorId: true },
    });
    const isCreator = room?.creatorId === client.data.userId;
    const isStaff = ['admin', 'moderator'].includes(client.data.role);
    if (!isCreator && !isStaff) return { ok: false, error: 'forbidden' };
    if (!['warn', 'mute'].includes(body.action)) return { ok: false, error: 'forbidden' };
    if (body.targetUserId === room?.creatorId) return { ok: false, error: 'forbidden' };

    const durationSec = Math.min(Math.max(body.durationSec ?? 600, 10), 60 * 60 * 24);
    await this.reports.muteInRoom(body.roomId, body.targetUserId, durationSec);

    this.server.to(`user:${body.targetUserId}`).emit('moderation:notice', {
      action: body.action,
      reason: body.reason ?? 'You were muted by the host.',
      expiresAt: new Date(Date.now() + durationSec * 1000).toISOString(),
      roomId: body.roomId,
    });
    // Also inform the room so moderators see the action took effect.
    this.server.to(`room:${body.roomId}`).emit('chat:message', {
      roomId: body.roomId,
      message: {
        id: `mod-${Date.now()}`,
        conversationId: '',
        senderId: client.data.userId,
        kind: 'system',
        content: `A participant was ${body.action === 'mute' ? 'muted' : 'warned'} by the host.`,
        status: 'sent',
        createdAt: new Date().toISOString(),
      },
    });
    return { ok: true };
  }

  @SubscribeMessage('chat:typing')
  onTyping(@ConnectedSocket() client: AuthedSocket, @MessageBody() body: { roomId: string; typing: boolean }) {
    if (!this.hasRoom(client, body.roomId)) return;
    client.to(`room:${body.roomId}`).emit('chat:typing', {
      roomId: body.roomId,
      userId: client.data.userId,
      typing: body.typing,
    });
    return { ok: true };
  }

  @SubscribeMessage('gift:send')
  async onGift(
    @ConnectedSocket() client: AuthedSocket,
    @MessageBody() body: { roomId: string; giftId?: string; amountTokens?: number; idempotencyKey?: string },
  ) {
    if (!this.hasRoom(client, body.roomId)) return { ok: false, error: 'unauthorized' };
    if (!body.giftId && body.amountTokens === undefined) {
      return { ok: false, error: 'gift_not_found' };
    }
    const key =
      body.idempotencyKey ??
      `${client.data.userId}:${body.roomId}:${body.giftId ?? body.amountTokens}:${Date.now()}`;
    try {
      const result = await this.gifts.send(
        client.data.userId,
        body.roomId,
        body.giftId ?? null,
        key,
        body.amountTokens,
      );
      // Every other acked handler on this gateway nests its payload under
      // `data`; clients unwrap that and treat a missing `data` as a failure.
      return { ok: true, data: { balance: result.balance } };
    } catch (e) {
      return this.err((e as Error).message);
    }
  }

  // --- Chat pinning (creator / staff only) ---

  @SubscribeMessage('chat:pin')
  async onChatPin(
    @ConnectedSocket() client: AuthedSocket,
    @MessageBody() body: { roomId: string; messageId: string },
  ) {
    if (!this.hasRoom(client, body.roomId)) return { ok: false, error: 'unauthorized' };
    const room = await this.prisma.room.findUnique({
      where: { id: body.roomId },
      select: { creatorId: true },
    });
    if (!room) return { ok: false, error: 'not_found' };
    const isCreator = room.creatorId === client.data.userId;
    const isStaff = ['admin', 'moderator'].includes(client.data.role);
    if (!isCreator && !isStaff) return { ok: false, error: 'forbidden' };

    // The pinned message must belong to the room's own conversation.
    const conversation = await this.chat.conversationForRoom(body.roomId);
    const message = await this.prisma.message.findFirst({
      where: { id: body.messageId, conversationId: conversation.id },
      select: { id: true, conversationId: true, senderId: true, kind: true, content: true, status: true, moderatedReason: true, createdAt: true },
    });
    if (!message) return { ok: false, error: 'not_found' };

    // A room has at most one pinned message; re-pinning replaces it.
    await this.prisma.pinnedMessage.deleteMany({ where: { roomId: body.roomId } });
    await this.prisma.pinnedMessage.create({
      data: { roomId: body.roomId, messageId: message.id, pinnedBy: client.data.userId },
    });
    const pinned = { roomId: body.roomId, message: { ...message, createdAt: message.createdAt.toISOString() } };
    this.server.to(`room:${body.roomId}`).emit('chat:pinned', pinned);
    return { ok: true, data: pinned };
  }

  @SubscribeMessage('chat:unpin')
  async onChatUnpin(
    @ConnectedSocket() client: AuthedSocket,
    @MessageBody() body: { roomId: string },
  ) {
    if (!this.hasRoom(client, body.roomId)) return { ok: false, error: 'unauthorized' };
    const room = await this.prisma.room.findUnique({
      where: { id: body.roomId },
      select: { creatorId: true },
    });
    if (!room) return { ok: false, error: 'not_found' };
    const isCreator = room.creatorId === client.data.userId;
    const isStaff = ['admin', 'moderator'].includes(client.data.role);
    if (!isCreator && !isStaff) return { ok: false, error: 'forbidden' };

    const removed = await this.prisma.pinnedMessage.deleteMany({ where: { roomId: body.roomId } });
    if (removed.count > 0) {
      this.server.to(`room:${body.roomId}`).emit('chat:unpinned', { roomId: body.roomId });
    }
    return { ok: true };
  }

  // --- RTC signaling (mediasoup) ---

  @SubscribeMessage('rtc:getRouterRtpCapabilities')
  async getCaps(@ConnectedSocket() client: AuthedSocket, @MessageBody() body: { roomId: string }) {
    if (!(await this.canAccessRoom(client.data.userId, body.roomId))) return this.err('unauthorized');
    try {
      const { routerRtpCapabilities } = await this.media.createRouter(body.roomId);
      return { ok: true, data: routerRtpCapabilities };
    } catch (e) {
      return this.err((e as Error).message);
    }
  }

  @SubscribeMessage('rtc:createTransport')
  async createTransport(
    @ConnectedSocket() client: AuthedSocket,
    @MessageBody() body: { roomId: string; direction: 'producer' | 'consumer' },
  ) {
    if (!(await this.canAccessRoom(client.data.userId, body.roomId))) return this.err('unauthorized');
    try {
      const transport = await this.media.createTransport(body.roomId, body.direction);
      return {
        ok: true,
        data: {
          id: transport.id,
          iceParameters: transport.iceParameters,
          iceCandidates: transport.iceCandidates,
          dtlsParameters: transport.dtlsParameters,
          iceServers: transport.iceServers,
        },
      };
    } catch (e) {
      return this.err((e as Error).message);
    }
  }

  @SubscribeMessage('rtc:connectTransport')
  async connectTransport(
    @ConnectedSocket() client: AuthedSocket,
    @MessageBody() body: { roomId: string; transportId: string; dtlsParameters: unknown },
  ) {
    if (!(await this.canAccessRoom(client.data.userId, body.roomId))) return this.err('unauthorized');
    try {
      await this.media.connectTransport(body.roomId, body.transportId, body.dtlsParameters);
      return { ok: true, data: true };
    } catch (e) {
      return this.err((e as Error).message);
    }
  }

  @SubscribeMessage('rtc:produce')
  async produce(
    @ConnectedSocket() client: AuthedSocket,
    @MessageBody() body: {
      roomId: string;
      transportId: string;
      kind: 'audio' | 'video';
      rtpParameters: unknown;
    },
  ) {
    if (!(await this.canAccessRoom(client.data.userId, body.roomId))) return this.err('unauthorized');
    if (!(await this.canProduce(client.data.userId, body.roomId))) return this.err('unauthorized');
    try {
      const { producerId } = await this.media.produce(
        body.roomId,
        body.transportId,
        body.kind,
        body.rtpParameters,
      );
      // Notify other participants (viewers) that a new producer exists.
      client.to(`room:${body.roomId}`).emit('rtc:newProducer', {
        roomId: body.roomId,
        producerId,
        kind: body.kind,
      });
      return { ok: true, data: producerId };
    } catch (e) {
      return this.err((e as Error).message);
    }
  }

  @SubscribeMessage('rtc:consume')
  async consume(
    @ConnectedSocket() client: AuthedSocket,
    @MessageBody() body: {
      roomId: string;
      transportId: string;
      producerId: string;
      rtpCapabilities: unknown;
    },
  ) {
    if (!(await this.canAccessRoom(client.data.userId, body.roomId))) return this.err('unauthorized');
    // Privacy gate: in the creator's PUBLIC room, no media flows while the
    // creator is inside a private engagement — non-staff consumers get
    // rejected so private content can never be pulled, even by hand.
    const room = await this.prisma.room.findUnique({
      where: { id: body.roomId },
      select: { type: true, creatorId: true },
    });
    if (room?.type === 'public') {
      const creatorStatus = await this.presence.getStatus(room.creatorId);
      if (
        (creatorStatus === 'private_group' || creatorStatus === 'one_to_one') &&
        !(this.isStaffOrCreator(client.data.userId, client.data.role, room.creatorId))
      ) {
        return this.err('creator_busy');
      }
    }
    try {
      const consumer = await this.media.consume(
        body.roomId,
        body.transportId,
        body.producerId,
        body.rtpCapabilities,
      );
      return { ok: true, data: consumer };
    } catch (e) {
      return this.err((e as Error).message);
    }
  }

  @SubscribeMessage('rtc:pause')
  async pause(@ConnectedSocket() client: AuthedSocket, @MessageBody() body: { roomId: string }) {
    return this.setPaused(client, body.roomId, true);
  }

  @SubscribeMessage('rtc:resume')
  async resume(@ConnectedSocket() client: AuthedSocket, @MessageBody() body: { roomId: string }) {
    return this.setPaused(client, body.roomId, false);
  }

  private async setPaused(client: AuthedSocket, roomId: string, paused: boolean) {
    if (!(await this.canAccessRoom(client.data.userId, roomId))) return this.err('unauthorized');

    const room = await this.prisma.room.findUnique({
      where: { id: roomId },
      select: { creatorId: true },
    });
    if (!room || room.creatorId !== client.data.userId) return this.err('unauthorized');

    try {
      await this.media.setPaused(roomId, paused);
    } catch (e) {
      return this.err((e as Error).message);
    }

    await this.prisma.room.update({
      where: { id: roomId },
      data: { status: paused ? 'paused' : 'live' },
    });
    this.server.to(`room:${roomId}`).emit(paused ? 'stream:paused' : 'stream:resumed', { roomId });
    if (!paused) {
      // Viewers may have torn their consumers down while paused; re-announce
      // the producers so video rebuilds without a refresh.
      await this.fanoutProducers(roomId);
    }
    return { ok: true };
  }

  // --- Internal event fan-out ---

  @OnEvent(InternalEvent.StreamStarted)
  async onStreamStarted(payload: { roomId: string }) {
    // The room itself (anyone already joined) + the discovery channel so
    // live grids everywhere prepend the card without a refetch.
    let room = null;
    try {
      room = await this.streams.get(payload.roomId);
    } catch {
      room = null;
    }
    this.server.to(`room:${payload.roomId}`).emit('stream:started', { roomId: payload.roomId, room });
    this.server.to('discovery').emit('stream:started', { roomId: payload.roomId, room });
  }

  @OnEvent(InternalEvent.StreamEnded)
  onStreamEnded(payload: { roomId: string }) {
    this.server.to(`room:${payload.roomId}`).emit('stream:ended', { roomId: payload.roomId });
    this.server.to('discovery').emit('stream:ended', { roomId: payload.roomId });
  }

  @OnEvent(InternalEvent.CreatorStatusChanged)
  async onCreatorStatusChanged(payload: { userId: string; status: CreatorStatus; roomId?: string | null }) {
    const update = { userId: payload.userId, status: payload.status, roomId: payload.roomId ?? null };
    // Subscribers (followers / current room viewers) + the creator's own sockets.
    this.server.to(`creator:${payload.userId}`).emit('presence:update', update);
    this.server.to(`user:${payload.userId}`).emit('presence:update', update);
    // Discovery channel: every connected client hears mode changes so grids
    // flip cards to "In a private call" etc. instantly, without a refetch
    // and without per-card presence:join subscriptions.
    this.server.to('discovery').emit('presence:update', update);

    // Notify the creator's live public room so viewers can switch overlay.
    const room = await this.prisma.room.findFirst({
      where: { creatorId: payload.userId, type: 'public', status: { in: ['live', 'paused'] } },
      select: { id: true },
    });
    if (room) {
      this.server.to(`room:${room.id}`).emit('creator:mode', { roomId: room.id, status: payload.status });
      if (payload.status === 'live') {
        this.server.to(`room:${room.id}`).emit('stream:resumed', { roomId: room.id });
        // Clients tore their consumers down while the creator was private;
        // re-announce the producers so video rebuilds without a refresh.
        await this.fanoutProducers(room.id);
      } else {
        this.server.to(`room:${room.id}`).emit('stream:paused', { roomId: room.id });
      }
    }
  }

  /** Re-announce every active producer of a room to its members. */
  private async fanoutProducers(roomId: string) {
    const producers = await this.media.listProducers(roomId).catch(() => [] as { producerId: string; kind: string }[]);
    for (const p of producers) {
      this.server.to(`room:${roomId}`).emit('rtc:newProducer', { roomId, producerId: p.producerId, kind: p.kind });
    }
  }

  @OnEvent(InternalEvent.ViewerCount)
  onViewerCount(payload: { roomId: string; count: number }) {
    this.server.to(`room:${payload.roomId}`).emit('stream:viewer-count', payload);
  }

  @OnEvent(InternalEvent.ChatMessage)
  onChatMessage(payload: { roomId?: string; message: unknown }) {
    if (!payload.roomId) return;
    this.server.to(`room:${payload.roomId}`).emit('chat:message', {
      roomId: payload.roomId,
      message: payload.message,
    });
  }

  @OnEvent(InternalEvent.GiftSent)
  onGiftSent(payload: {
    roomId: string;
    senderId: string;
    recipientId: string;
    giftId: string | null;
    giftName: string;
    iconUrl: string | null;
    amountTokens: number;
    senderName: string;
  }) {
    const { roomId, ...tip } = payload;
    this.server.to(`room:${roomId}`).emit('gift:received', { roomId, ...tip });
  }

  @OnEvent(InternalEvent.WalletBalance)
  onWalletBalance(payload: { userId: string; balance: number }) {
    this.server.to(`user:${payload.userId}`).emit('wallet:balance', { balance: payload.balance });
  }

  @OnEvent(InternalEvent.NotificationCreated)
  onNotificationCreated(payload: { userId: string; notificationId: string }) {
    this.server.to(`user:${payload.userId}`).emit('notification:new', { notificationId: payload.notificationId });
  }

  @OnEvent(InternalEvent.ModerationNotice)
  onModerationNotice(payload: {
    userId: string;
    action: ModerationActionType;
    reason: string;
    expiresAt: string | null;
  }) {
    this.server.to(`user:${payload.userId}`).emit('moderation:notice', {
      action: payload.action,
      reason: payload.reason,
      expiresAt: payload.expiresAt,
    });
  }

  @OnEvent(InternalEvent.StreamStopped)
  async onStreamStopped(payload: { roomId: string; reason?: string; creatorId?: string }) {
    this.server.to(`room:${payload.roomId}`).emit('stream:stopped', {
      roomId: payload.roomId,
      reason: payload.reason ?? 'This stream was stopped by our team.',
    });
    this.server.to(`room:${payload.roomId}`).emit('stream:ended', { roomId: payload.roomId });
    if (payload.creatorId) {
      this.server.to(`user:${payload.creatorId}`).emit('stream:stopped', {
        roomId: payload.roomId,
        reason: payload.reason ?? 'Your stream was stopped by our team.',
      });
    }
  }

  @OnEvent(InternalEvent.SessionRequested)
  onSessionRequested(payload: { sessionId: string; creatorId: string; viewerId: string; type: string }) {
    this.server.to(`user:${payload.creatorId}`).emit('session:incoming', {
      sessionId: payload.sessionId,
      type: payload.type,
      viewerId: payload.viewerId,
    });
  }

  @OnEvent(InternalEvent.SessionAccepted)
  onSessionAccepted(payload: { sessionId: string; viewerId: string; creatorId?: string; type?: string }) {
    this.server.to(`user:${payload.viewerId}`).emit('session:accepted', {
      sessionId: payload.sessionId,
      type: payload.type,
    });
  }

  @OnEvent(InternalEvent.SessionDeclined)
  onSessionDeclined(payload: { sessionId: string; viewerId: string; type?: string }) {
    this.server.to(`user:${payload.viewerId}`).emit('session:declined', {
      sessionId: payload.sessionId,
      type: payload.type,
    });
  }

  @OnEvent(InternalEvent.SessionCancelled)
  onSessionCancelled(payload: { sessionId: string; creatorId: string }) {
    this.server.to(`user:${payload.creatorId}`).emit('session:cancelled', { sessionId: payload.sessionId });
  }

  @OnEvent(InternalEvent.SessionTick)
  onSessionTick(payload: { sessionId: string; creatorId: string; viewerId: string; tokens: number; balance: number }) {
    const { sessionId, tokens, balance } = payload;
    this.server.to(`user:${payload.viewerId}`).emit('session:tick', { sessionId, tokens, balance });
    this.server.to(`user:${payload.creatorId}`).emit('session:tick', { sessionId, tokens, balance });
  }

  @OnEvent(InternalEvent.SessionLowBalance)
  onSessionLowBalance(payload: { sessionId: string; viewerId: string; creatorId?: string; balance: number }) {
    this.server.to(`user:${payload.viewerId}`).emit('session:low-balance', {
      sessionId: payload.sessionId,
      balance: payload.balance,
    });
    if (payload.creatorId) {
      this.server.to(`user:${payload.creatorId}`).emit('session:low-balance', {
        sessionId: payload.sessionId,
        balance: payload.balance,
      });
    }
  }

  @OnEvent(InternalEvent.SessionEnded)
  onSessionEnded(payload: { sessionId: string; creatorId: string; viewerId: string }) {
    this.server.to(`user:${payload.creatorId}`).emit('session:ended', { sessionId: payload.sessionId });
    this.server.to(`user:${payload.viewerId}`).emit('session:ended', { sessionId: payload.sessionId });
  }

  @OnEvent(InternalEvent.PrivateGroupAnnounced)
  onPrivateGroupAnnounced(payload: { groupId: string; roomId: string; priceTokens: number; scheduledForAt: string | null }) {
    this.server.to(`room:${payload.roomId}`).emit('private-group:announced', payload);
  }

  @OnEvent(InternalEvent.PrivateGroupStarted)
  onPrivateGroupStarted(payload: { groupId: string; roomId: string }) {
    this.server.to(`room:${payload.roomId}`).emit('private-group:started', payload);
  }

  @OnEvent(InternalEvent.PrivateGroupCancelled)
  onPrivateGroupCancelled(payload: { groupId: string; roomId: string }) {
    this.server.to(`room:${payload.roomId}`).emit('private-group:cancelled', payload);
  }

  @OnEvent(InternalEvent.PrivateGroupJoined)
  onPrivateGroupJoined(payload: { groupId: string; roomId: string; viewerId: string }) {
    this.server.to(`room:${payload.roomId}`).emit('private-group:joined', payload);
  }

  @OnEvent(InternalEvent.CreatorInCall)
  async onCreatorInCall(payload: { creatorId: string; sessionId: string }) {
    await this.notifyCreatorRoom(payload.creatorId, 'creator:in-call', {
      sessionId: payload.sessionId,
    });
  }

  @OnEvent(InternalEvent.CreatorCallEnded)
  async onCreatorCallEnded(payload: { creatorId: string }) {
    await this.notifyCreatorRoom(payload.creatorId, 'creator:call-ended', {});
  }

  /**
   * Push a creator 1:1 call transition into their live public room so the
   * in-room overlay reacts, plus the discovery channel so grid cards that
   * missed the presence update (e.g. reconnecting sockets) still react.
   */
  private async notifyCreatorRoom(
    creatorId: string,
    event: 'creator:in-call' | 'creator:call-ended',
    extra: Record<string, string>,
  ) {
    const room = await this.prisma.room.findFirst({
      where: { creatorId, status: { in: ['live', 'paused'] }, type: 'public' },
      select: { id: true },
    });
    if (!room) return;
    this.server.to(`room:${room.id}`).emit(event, { roomId: room.id, ...extra });
  }

  @OnEvent(InternalEvent.ChatRequestIncoming)
  onChatRequestIncoming(payload: { requestId: string; creatorId: string; viewerId: string }) {
    this.server.to(`user:${payload.creatorId}`).emit('chat-request:incoming', {
      requestId: payload.requestId,
      viewerId: payload.viewerId,
    });
  }

  @OnEvent(InternalEvent.ChatRequestAccepted)
  onChatRequestAccepted(payload: {
    requestId: string;
    creatorId: string;
    viewerId: string;
    conversationId: string;
  }) {
    this.server.to(`user:${payload.creatorId}`).emit('chat-request:accepted', {
      requestId: payload.requestId,
      conversationId: payload.conversationId,
    });
    this.server.to(`user:${payload.viewerId}`).emit('chat-request:accepted', {
      requestId: payload.requestId,
      conversationId: payload.conversationId,
    });
  }

  @OnEvent(InternalEvent.ChatRequestDeclined)
  onChatRequestDeclined(payload: { requestId: string; creatorId: string; viewerId: string }) {
    this.server.to(`user:${payload.viewerId}`).emit('chat-request:declined', {
      requestId: payload.requestId,
    });
  }

  @OnEvent(InternalEvent.DirectMessage)
  onDirectMessage(payload: { conversationId: string; recipientId?: string; senderId: string; message: unknown }) {
    const event = 'dm:message';
    this.server.to(`user:${payload.senderId}`).emit(event, { conversationId: payload.conversationId, message: payload.message });
    if (payload.recipientId) {
      this.server.to(`user:${payload.recipientId}`).emit(event, { conversationId: payload.conversationId, message: payload.message });
    }
  }

  private hasRoom(client: AuthedSocket, roomId: string): boolean {
    return Boolean(client.data.userId) && Boolean(roomId);
  }

  /** Room creator or staff (admin/moderator) — exempt from media gates. */
  private isStaffOrCreator(userId: string, role: string | undefined, creatorId: string): boolean {
    if (!userId) return false;
    if (userId === creatorId) return true;
    return role === 'admin' || role === 'moderator';
  }

  private async canAccessRoom(userId: string, roomId: string): Promise<boolean> {
    if (!userId || !roomId) return false;
    // Banned/suspended users are locked out of rooms (Redis-first check).
    if (await this.reports.isBanned(userId)) return false;
    const room = await this.prisma.room.findUnique({
      where: { id: roomId },
      select: { creatorId: true, type: true },
    });
    if (room) {
      if (room.creatorId === userId) return true;
      if (room.type === 'public') return true;
      const entry = await this.prisma.tokenLedger.findFirst({
        where: { userId, reason: 'group_room', refType: 'room', refId: roomId },
      });
      if (entry) return true;
      // Booked seats of scheduled calls grant the room they start.
      const booking = await this.prisma.callBooking.findFirst({
        where: { viewerId: userId, status: { in: ['booked', 'joined'] }, call: { roomId } },
      });
      return Boolean(booking);
    }
    const session = await this.prisma.privateSession.findUnique({
      where: { id: roomId },
      select: { creatorId: true, viewerId: true, status: true },
    });
    if (!session) return false;
    return session.creatorId === userId || session.viewerId === userId;
  }

  private async canProduce(userId: string, roomId: string): Promise<boolean> {
    const room = await this.prisma.room.findUnique({
      where: { id: roomId },
      select: { creatorId: true },
    });
    if (room) return room.creatorId === userId;

    const session = await this.prisma.privateSession.findUnique({
      where: { id: roomId },
      select: { creatorId: true, viewerId: true, status: true },
    });
    if (!session || session.status !== 'in_progress') return false;
    return session.creatorId === userId || session.viewerId === userId;
  }

  private async broadcastViewerCount(roomId: string) {
    const count = await this.recountViewers(roomId);
    if (count === null) return;
    this.server.to(`room:${roomId}`).emit('stream:viewer-count', { roomId, count });
  }

  /**
   * Canonical viewer count: live sockets in the room minus the creator.
   * The only writer of `currentParticipants` — Redis counters elsewhere
   * were removed so there is a single source of truth.
   */
  private async recountViewers(roomId: string): Promise<number | null> {
    const room = await this.prisma.room.findUnique({
      where: { id: roomId },
      select: { creatorId: true },
    });
    if (!room) return null;

    const sockets = await this.server.in(`room:${roomId}`).fetchSockets();
    const count = sockets.filter((s) => s.data.userId !== room.creatorId).length;

    await this.prisma.room.update({
      where: { id: roomId },
      data: { currentParticipants: count },
    });
    return count;
  }

  private err(detail: string) {
    return { ok: false, error: detail };
  }
}
