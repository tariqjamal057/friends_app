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
  async onJoin(@ConnectedSocket() client: AuthedSocket, @MessageBody() body: { roomId: string; since?: string }) {
    const { roomId } = body;
    if (!(await this.canAccessRoom(client.data.userId, roomId))) return this.err('unauthorized');

    client.join(`room:${roomId}`);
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
    return {
      ok: true,
      data: {
        roomStatus: room?.status ?? null,
        creatorStatus,
        viewerCount,
      },
    };
  }
  @SubscribeMessage('stream:leave')
  async onLeave(@ConnectedSocket() client: AuthedSocket, @MessageBody() body: { roomId: string }) {
    const { roomId } = body;
    client.leave(`room:${roomId}`);
    client.data.roomId = undefined;
    await this.broadcastViewerCount(roomId);
    return { ok: true };
  }

  @SubscribeMessage('presence:join')
  onPresenceJoin(
    @ConnectedSocket() client: AuthedSocket,
    @MessageBody() body: { creatorIds: string[] },
  ) {
    if (!client.data.userId) return { ok: false, error: 'unauthorized' };
    for (const id of body.creatorIds ?? []) {
      if (id) client.join(`creator:${id}`);
    }
    return { ok: true };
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

    // Creator word filters for their own rooms.
    const room = await this.prisma.room.findUnique({
      where: { id: body.roomId },
      select: { creatorId: true, creator: { select: { creatorProfile: { select: { wordFilters: true } } } } },
    });
    let content = body.content;
    const filters = room?.creator?.creatorProfile?.wordFilters ?? [];
    if (filters.length > 0) {
      const pattern = new RegExp(`(${filters.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})`, 'gi');
      if (pattern.test(content)) {
        content = content.replace(pattern, '***');
      }
    }

    const conversation = await this.chat.conversationForRoom(body.roomId);
    await this.chat.sendMessage(conversation.id, client.data.userId, content, body.kind, body.roomId);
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
    @MessageBody() body: { roomId: string; giftId: string; idempotencyKey?: string },
  ) {
    if (!this.hasRoom(client, body.roomId)) return { ok: false, error: 'unauthorized' };
    const key = body.idempotencyKey ?? `${client.data.userId}:${body.roomId}:${body.giftId}:${Date.now()}`;
    try {
      const result = await this.gifts.send(client.data.userId, body.roomId, body.giftId, key);
      return { ok: true, balance: result.balance };
    } catch (e) {
      return this.err((e as Error).message);
    }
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
    giftId: string;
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
    if (payload.creatorId) void this.emitCreatorInCall(payload.creatorId, payload.sessionId);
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
    void this.emitCreatorCallEnded(payload.creatorId);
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

  private async emitCreatorInCall(creatorId: string, sessionId: string) {
    const room = await this.prisma.room.findFirst({
      where: { creatorId, status: { in: ['live', 'paused'] }, type: 'public' },
      select: { id: true },
    });
    if (room) {
      this.server.to(`room:${room.id}`).emit('creator:in-call', { roomId: room.id, sessionId });
    }
  }

  private async emitCreatorCallEnded(creatorId: string) {
    const room = await this.prisma.room.findFirst({
      where: { creatorId, status: { in: ['live', 'paused'] }, type: 'public' },
      select: { id: true },
    });
    if (room) {
      this.server.to(`room:${room.id}`).emit('creator:call-ended', { roomId: room.id });
    }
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
