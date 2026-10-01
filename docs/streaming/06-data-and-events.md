# 06 — Data model, event catalogs, Redis & infra

## 1. Prisma models (streaming-relevant, `apps/api/prisma/schema.prisma`)

### `Room` (`rooms`)
`id uuid · creatorId →User(Cascade) · type RoomType(public|paid_group|private_group|
private_voice|private_video, dft public) · title · description? · categoryId?/subcategoryId?
· language? · status RoomStatus(scheduled|live|paused|ended|cancelled, dft scheduled) ·
priceTokens dft 0 · participantLimit dft 0 · currentParticipants dft 0 (gateway-owned) ·
viewCount dft 0 · lastOpenedAt? · startedAt? · endedAt? · mediasoupRoomId? ·
parentRoomId →Room("room_parent") + childRooms[] · scheduledForAt? · participants[] ·
conversations[]`. Indexes: status, categoryId, subcategoryId, parentRoomId, viewCount,
lastOpenedAt.

`parentRoomId` is the spine of groups: every `private_group` points at its `public` origin;
`type` distinguishes what an id refers to at runtime.

### `RoomParticipant` (`room_participants`)
`@@id([roomId, userId]) · role ParticipantRole(viewer|creator|moderator) · muted dft false ·
joinedAt dft now() · leftAt?`. The "open" participant row (`leftAt = null`) is the pair the
gateway recount and participant listings read.

### `PrivateSession` (`private_sessions`) + `SessionBillingTick` (`session_billing_ticks`)
`creatorId · viewerId · type (voice|video) · status (requested|accepted|in_progress|ended|
declined|cancelled) · ratePerMinTokens · startedAt? · endedAt? · durationSec dft 0 ·
totalTokens dft 0 · mediasoupRoomId? (= the session id) · billingTicks[]`.
`SessionBillingTick`: `sessionId(Cascade) · tickAt dft now() · tokens Int` — the audit trail
of every 60 s debit. Indexes `[creatorId,status]`, `[viewerId]`, `[sessionId,tickAt]`.
(`accepted` exists in the enum but the accept path writes `in_progress` directly.)

### `ScheduledCall` (`scheduled_calls`) + `CallBooking` (`call_bookings`)
Call: `mode (one_to_one|group) · kind (voice|video) · pricePerMinTokens dft 0 ·
entryTokens dft 0 · durationMin dft 15 · maxSeats dft 1 · scheduledAt · status
(scheduled|live|completed|cancelled) · sessionId? · roomId? · bookings[]`.
Booking: `@@unique([callId, viewerId]) · status (booked|joined|cancelled|refunded) ·
tokensPaid dft 0 · chargeSeq dft 0` (`chargeSeq` makes repeated charges/refunds idempotent).

### Money: `TokenLedger` (`token_ledger`)
`userId · direction (credit|debit) · amountTokens · reason LedgerReason(purchase|gift|
group_room|private_session|membership|refund|bonus|promo|payout) · refType? · refId? ·
balanceAfter Int · idempotencyKey @unique`. Daily rollups `EarningsDaily`/`SpendDaily` are
written in the same transaction (`@@unique([creatorId|userId, day, reason])`). LedgerService
re-reconciles balances every 6 h.

### Others
`ScheduledStream` (studio schedule page → `upcoming` cards), `Conversation(type:'room',
roomId?)/ConversationMember/Message(kind text|emoji|system|gift, status)`,
`PinnedMessage(roomId+messageId)`, `CreatorProfile(presence CreatorStatus dft offline,
isAvailable dft false, wordFilters String[], handle @unique …)`,
`CreatorRates(voice/videoRatePerMinTokens, groupRoomPriceTokens, giftsEnabled,
scheduleLeadMinutes dft 5)`, `GiftCatalog(tokenPrice, active, sortOrder)` +
`Gift(roomId, sender, recipient, amountTokens, idempotencyKey @unique)`.

Stream-related enums: `RoomType`, `RoomStatus`, `CreatorStatus(offline|online|live|
private_group|one_to_one)`, `PrivateSessionType/Status`, `CallMode/Kind/Status`,
`CallBookingStatus`, `LedgerDirection/Reason`, `ConnectionState`,
`MessageKind/Status`, `ParticipantRole`.

## 2. Socket event catalog (gateway `events.gateway.ts`)

### Client → Server (ack style)

| Event | Payload | Ack data | Errors |
|---|---|---|---|
| `stream:join` | `{roomId, since?, chatOnly?}` | `{roomStatus, creatorStatus, viewerCount, participants}` + side-effect `chat:backlog`, `chat:bot-message` | `unauthorized` |
| `stream:leave` | `{roomId}` | — | |
| `presence:join` | `{creatorIds[]}` | `{statuses: Record<id, CreatorStatus>}` | `unauthorized` |
| `presence:heartbeat` | — | — | `unauthorized` |
| `chat:send` | `{roomId, content, kind?}` | — | `moderated` / `muted` / passthrough |
| `chat:typing` | `{roomId, typing}` | — | |
| `moderation:action` | `{roomId, targetUserId, action, durationSec?, reason?}` | — | `forbidden` |
| `gift:send` | `{roomId, giftId, idempotencyKey?}` | `{balance}` | passthrough e.g. `TIPS_DISABLED`-style messages |
| `rtc:getRouterRtpCapabilities` | `{roomId}` | capabilities | |
| `rtc:createTransport` | `{roomId, direction}` | `{id, iceParameters, iceCandidates, dtlsParameters, iceServers}` | |
| `rtc:connectTransport` | `{roomId, transportId, dtlsParameters}` | `true` | |
| `rtc:produce` | `{roomId, transportId, kind, rtpParameters}` | producerId | |
| `rtc:consume` | `{roomId, transportId, producerId, rtpCapabilities}` | `{id, producerId, kind, rtpParameters}` | `creator_busy` |
| `rtc:pause` / `rtc:resume` | `{roomId}` | — | `unauthorized` |

### Server → Client

| Event | Target | Payload | Source |
|---|---|---|---|
| `chat:backlog` | joining socket | `{roomId, items: Message[]}` | `stream:join` |
| `rtc:newProducer` | replay socket / room | `{roomId, producerId, kind}` | join replay · `rtc:produce` · `fanoutProducers` |
| `stream:viewer-count` | room | `{roomId, count}` | join/leave/disconnect recount |
| `stream:participants` | room | `{roomId, participants}` | `stream:join` — role map refresh, so a creator's chat re-tints viewers who arrive mid-show |
| `stream:paused` / `stream:resumed` | room | `{roomId}` | `rtc:pause/resume` · `creator.status-changed` |
| `stream:started` | room + discovery | `{roomId, room}` | `stream.started` |
| `stream:ended` | room + discovery | `{roomId}` | `stream.ended` / `stream.stopped` |
| `stream:stopped` | room + creator user | `{roomId, reason}` | admin force-stop |
| `creator:mode` | creator public room | `{roomId, status}` | `creator.status-changed` |
| `chat:message` | room | `{roomId, message}` | `chat.message` |
| `chat:bot-message` | joining socket | `{roomId, message, forUserId}` | `stream:join` welcome-bot greeting, also persisted to the room history |
| `gift:received` | room | `{roomId, senderId, recipientId, giftId, giftName, iconUrl, amountTokens, senderName}` | `gift.sent` |
| `presence:update` | creator:{id}, user:{id}, discovery | `{userId, status, roomId?}` | `creator.status-changed` |
| `session:incoming` | user:{creatorId} | `{sessionId, type, viewerId}` | `session.requested` |
| `session:accepted` / `session:declined` / `session:cancelled` | user:{viewer|creator} | `{sessionId, type?}` | `session.*` |
| `session:tick` | user:{viewerId} AND user:{creatorId} | `{sessionId, tokens(rate*tickCount), balance}` | `session.tick` |
| `session:low-balance` | both users | `{sessionId, balance}` | `session.low-balance` |
| `session:ended` | both users | `{sessionId}` | `session.ended` |
| `private-group:announced` / `:started` / `:cancelled` / `:joined` | room | `passthrough { groupId, roomId, priceTokens?, scheduledForAt?, viewerId? }` | `private-group.*` |
| `creator:in-call` / `creator:call-ended` | live public room | `{roomId, sessionId?}` | `creator.in-call/call-ended` |
| `wallet:balance` | user | `{balance}` | `wallet.balance` |
| `notification:new` | user | `{notificationId}` | `notification.created` |
| `moderation:notice` | user | `{action, reason, expiresAt}` | `moderation.notice` |
| `dm:message` | sender + recipient | `{conversationId, message}` | `dm.message` |

## 3. Internal EventEmitter2 bus (`apps/api/src/common/events.ts`)

`InternalEvent.StreamStarted='stream.started' {roomId}` · `StreamEnded='stream.ended'` ·
`ViewerCount='stream.viewer-count' {roomId,count}` · `ChatMessage='chat.message' {roomId?,message}` ·
`NewProducer='rtc.new-producer'` · `GiftSent='gift.sent'` · `WalletBalance='wallet.balance' {userId,balance}` ·
`DirectMessage='dm.message'` · `SessionRequested='session.requested'` · `SessionAccepted` ·
`SessionDeclined` · `SessionCancelled` · `SessionEnded` · `SessionLowBalance` · `SessionTick` ·
`PrivateGroupAnnounced/Started/Cancelled/Joined` · `CreatorInCall='creator.in-call'` ·
`CreatorCallEnded='creator.call-ended'` · `CreatorStatusChanged='creator.status-changed'
{userId, status, roomId?}` · `NotificationCreated` · `ModerationNotice` ·
`StreamStopped='stream.stopped' {roomId, reason?, creatorId?}` (admin) · `ReportFiled`.

## 4. Redis key reference (ioredis, `REDIS_URL`)

| Key | Purpose | Ops / TTL |
|---|---|---|
| `presence:{userId}` | creator status cache (DB authoritative) | `SET … EX 90` · GET/MGET · DEL on clearStale · 30 s sweep |
| `lock:group-activate:{id}` | scheduled group activation across replicas | `SET 1 EX 60 NX` |
| `lock:reconcile` | streams 30 s reconciler | `SET EX 25 NX` |
| `lock:call-book:{callId}` | booking seat serialization | `SET EX 10 NX`, DEL in finally |
| `lock:calls-reconcile` | calls orphan sweep | `SET EX 25 NX` |
| `room:{roomId}:viewers` | **legacy** counter key — only `DEL` during teardown | |
| `ban:user:{userId}` | chat/room access ban (value = status or ttl) | SET EX / no-TTL / DEL |
| `mute:room:{roomId}:user:{userId}` | per-room chat mute | `SET 1 EX duration` (10 s–24 h) |
| `flag:{key}` | feature-flag cache | `SET 1|0 EX 300` |
| `blocks:{userId}` | blocked-user set | SADD/SREM/SISMEMBER |

Viewer counts are **not** stored in Redis: `recountViewers()` is the single source of truth.
No Redis pub/sub at all.

## 5. Infrastructure map

### Dev (`docker-compose.yml`)
| Service | Port | Notes |
|---|---|---|
| postgres 16 | 5432 | user/pass/db `friendlive` |
| redis 7 | 6379 | `--appendonly yes` |
| coturn | 3478 + relay 49160–49200 (host network) | long-term creds, realm `friendlive.dev` |

### Prod (`deploy/docker-compose.prod.yml` + ansible)
- `media`: port 3002 + **10000–10100 udp+tcp** (mediasoup RTC range mapped from 40000–49999).
- `api`: 3001 internal; `MEDIA_SERVICE_URL=http://media:3002`; JWT access TTL 900 s.
- SPAs: nginx images proxying `/api/*` and `/socket.io/*` to the API (`VITE_API_BASE=/api/v1`).
- Caddy on 80/443(/443 udp, HTTP3): `app.leadsdoctor.duckdns.org` → web, `studio.…` → studio,
  `admin.…` → admin; ACME email configured.
- coturn prod: `--use-auth-secret --static-auth-secret=${TURN_SECRET}`, realm `friendlive.dev`.
- Ansible: `announced_ip 103.178.160.210`, `STUN_URLS stun:stun.l.google.com:19302`,
  firewall TCP 80/443/3002, UDP 10000-10100, 3478, 49160-49200.

### Timing constants worth memorizing
Presence TTL 90 s · presence/room sweeps 30 s · group scheduler 10 s · calls sweep 60 s ·
billing tick 60 s · ack timeout (clients) 8 s · mute default 600 s clamp [10, 86400] ·
group lead minutes clamp [1,15] (default `scheduleLeadMinutes`=5) · call duration clamp
[5,240] · maxSeats clamp [2,100] · booking lock 10 s · trending window 1 h ·
ledger balance reconcile 6 h · `useLiveRoom` retry cap 5 attempts · `useCall` retry cap 3.

### Known quirks worth remembering
- `contracts` `WsEventMap` declares `stream:join { roomId }` but clients send `since` too
  (undocumented-but-used backlog cursor).
- `Room.status: paused` is used both for "creator paused" and "creator in private engagement"
  (the two are distinguished by `CreatorStatus`/`creator:mode`, not by room status).
- `PrivateSessionStatus.accepted` exists but is unused by the accept path (goes straight to
  `in_progress`).
- `EventsGateway.canProduce` is only meaningful for the *session-as-room* case; real rooms
  produce exclusively via the creator check inside `rtc:produce`.
- Legacy redis viewer counters were removed; only `DEL` calls remain.
