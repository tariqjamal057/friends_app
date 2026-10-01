import type { Message } from './chat';
import type { ParticipantRoleMap, Room } from './room';
import type { MessageKind, CreatorStatus, ModerationActionType } from '../enums';

/**
 * WebSocket event payloads (Socket.io). Client→server events use the
 * semantic names listed below; the server replies with ack `{ ok, data? }`.
 */
export interface WsEventMap {
  // C→S
  'stream:join': { roomId: string; since?: string; chatOnly?: boolean };
  'session:join': { sessionId: string; since?: string };
  'stream:leave': { roomId: string };
  'chat:send': { roomId: string; content: string; kind?: MessageKind };
  'chat:typing': { roomId: string; typing: boolean };
  'rtc:getRouterRtpCapabilities': { roomId: string };
  'rtc:createTransport': { roomId: string; direction: 'producer' | 'consumer' };
  'rtc:connectTransport': { roomId: string; transportId: string; dtlsParameters: unknown };
  'rtc:produce': {
    roomId: string;
    transportId: string;
    kind: 'audio' | 'video';
    rtpParameters: unknown;
  };
  'rtc:consume': {
    roomId: string;
    transportId: string;
    producerId: string;
    rtpCapabilities: unknown;
  };
  'rtc:pause': { roomId: string };
  'rtc:resume': { roomId: string };
  'gift:send': { roomId: string; giftId?: string; amountTokens?: number };
  'session:request': { creatorId: string; type: 'voice' | 'video' };
  'session:accept': { sessionId: string };
  'session:decline': { sessionId: string };
  'session:end': { sessionId: string };
  'presence:heartbeat': Record<string, never>;
  'presence:join': { creatorIds: string[] };
  'moderation:action': {
    roomId: string;
    targetUserId: string;
    action: ModerationActionType;
    durationSec?: number;
    reason?: string;
  };
  'chat:pin': { roomId: string; messageId: string };
  'chat:unpin': { roomId: string };
  'chat-request:incoming': { requestId: string; viewerId: string };
  'chat-request:accepted': { requestId: string; conversationId: string };
  'chat-request:declined': { requestId: string };

  // S→C (discovery channel fans these out to every connected client)
  'stream:started': { roomId: string; room: Room | null };
  'stream:ended': { roomId: string };
  'stream:paused': { roomId: string };
  'stream:resumed': { roomId: string };
  'stream:viewer-count': { roomId: string; count: number };
  /**
   * The room's participant roles, refreshed whenever somebody joins or
   * leaves. A creator's chat is tinted by role, so a stale map would show
   * late arrivals as plain viewers for the rest of the session.
   */
  'stream:participants': { roomId: string; participants: ParticipantRoleMap };
  'stream:error': { roomId: string; code: string; detail: string };
  'chat:backlog': { roomId: string; items: Message[] };
  'chat:message': { roomId: string; message: Message };
  /**
   * A welcome-bot greeting, addressed to the joining viewer. Delivered
   * directly to that socket rather than the room, but persisted in the room
   * history so the next `chat:backlog` carries it too.
   */
  'chat:bot-message': { roomId: string; message: Message; forUserId: string };
  'chat:moderated': { roomId: string; messageId: string; reason?: string };
  'presence:update': { userId: string; status: CreatorStatus; roomId?: string | null };
  'rtc:newProducer': { roomId: string; producerId: string; kind: 'audio' | 'video' };
  'rtc:consumerClosed': { roomId: string; consumerId: string };
  'rtc:transportCreated': {
    roomId: string;
    transportId: string;
    direction: 'producer' | 'consumer';
    params: unknown;
  };
  'gift:received': {
    roomId: string;
    giftId: string | null;
    giftName: string;
    iconUrl: string | null;
    senderId: string;
    senderName: string;
    recipientId: string;
    amountTokens: number;
  };
  'chat:pinned': { roomId: string; message: Message };
  'chat:unpinned': { roomId: string };
  'wallet:balance': { balance: number };
  'session:incoming': { sessionId: string; type: 'voice' | 'video'; viewerId: string };
  'session:accepted': { sessionId: string; type?: string };
  'session:declined': { sessionId: string; type?: string };
  'session:cancelled': { sessionId: string };
  'session:tick': { sessionId: string; tokens: number; balance: number };
  'session:low-balance': { sessionId: string; balance: number };
  'session:ended': { sessionId: string };
  'private-group:announced': { groupId: string; roomId: string; priceTokens: number; scheduledForAt: string | null };
  'private-group:started': { groupId: string; roomId: string };
  'private-group:cancelled': { groupId: string; roomId: string };
  'private-group:joined': { groupId: string; roomId: string; viewerId: string };
  'creator:in-call': { roomId: string; sessionId: string };
  'creator:call-ended': { roomId: string };
  'creator:mode': { roomId: string; status: CreatorStatus };
  'dm:message': { conversationId: string; message: Message };
  'notification:new': { notificationId: string };
  'moderation:notice': {
    action: ModerationActionType;
    reason?: string;
    expiresAt?: string | null;
    roomId?: string;
  };
  'stream:stopped': { roomId: string; reason?: string };
}
