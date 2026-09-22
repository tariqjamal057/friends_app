# 02 — `apps/api`: the streaming orchestrator

Everything below lives in `apps/api/src/`. REST prefix is `/api/v1`. Socket.IO shares port
3001 (CORS from `CORS_ORIGINS`, default `http://localhost:5173`).

Chapters:
1. `events.gateway.ts` — the socket gateway (join, RTC relay, chat, gifts, moderation)
2. `streams.service.ts` — go-live, groups, purchase, reconcilers
3. `sessions.service.ts` — 1:1 sessions + 60 s billing engine
4. `calls.service.ts` — scheduled calls (1:1 and group)
5. `live-mode.service.ts` and `presence` — the mode machine
6. chat / gifts services

---

## 1. `events.gateway.ts` — `EventsGateway`

`@WebSocketGateway({ cors: { origin: CORS_ORIGINS.split(','), credentials: true } })`.
Injects: `jwt`, `media (MediaService)`, `chat`, `gifts`, `prisma`, `presence`, `reports`,
`streams`. Socket data: `client.data { userId, role, roomId? }` (`AuthedSocket`).

### Connection lifecycle
- `handleConnection`: reads `handshake.auth.token`, `jwt.verifyAsync`, requires
  `payload.type === 'access'`, sets `client.data.userId/role`, joins socket rooms
  `user:{payload.sub}` and `discovery`. **Any failure → `client.disconnect(true)`.**
- `handleDisconnect`: if the socket had `client.data.roomId` → `broadcastViewerCount(roomId)`.

Socket rooms joined over the lifetime: `user:{id}` · `discovery` · `room:{id}` · `creator:{id}`.

### Client → Server events (all ack `{ ok, data?|error? }`)

| Event | Payload | Handler summary |
|---|---|---|
| `stream:join` | `{ roomId, since? }` | `onJoin` (see below) |
| `stream:leave` | `{ roomId }` | clears `client.data.roomId`, recount |
| `presence:join` | `{ creatorIds: string[] }` | `presence.getManyStatuses` → `{ statuses }` |
| `presence:heartbeat` | — | TTL refresh of `presence:{userId}` |
| `chat:send` | `{ roomId, content, kind? }` | moderation pipeline (below) |
| `chat:typing` | `{ roomId, typing }` | re-emit to room **excluding sender** |
| `moderation:action` | `{ roomId, targetUserId, action, durationSec?, reason? }` | creator/staff only, `warn`/`mute` only, target ≠ creator, duration clamped 10 s–24 h (default 600 s) |
| `gift:send` | `{ roomId, giftId, idempotencyKey? }` | `gifts.send(userId, roomId, giftId, key)` |
| `rtc:getRouterRtpCapabilities` | `{ roomId }` | access gate → `media.createRouter` → capabilities |
| `rtc:createTransport` | `{ roomId, direction: 'producer'\|'consumer' }` | access gate → SFU transport + `iceServers` |
| `rtc:connectTransport` | `{ roomId, transportId, dtlsParameters }` | relay connect |
| `rtc:produce` | `{ roomId, transportId, kind, rtpParameters }` | **produce gate** (below) → `mediaService.produce` → broadcast `rtc:newProducer` to `room:{roomId}` |
| `rtc:consume` | `{ roomId, transportId, producerId, rtpCapabilities }` | **consume gate / privacy gate** (below) |
| `rtc:pause` / `rtc:resume` | `{ roomId }` | creator-only room pause (below) |

Error strings: `'unauthorized'`, `'moderated'` (banned), `'muted'` (room mute), `'forbidden'`,
`'creator_busy'`, plus passthroughs from services (e.g. `'Insufficient balance …'`).

### `onJoin(body { roomId, since })` — the join snapshot (numbered)

1. `canAccessRoom(userId, roomId)` — else `{ ok:false, error:'unauthorized' }`.
2. `client.join('room:{roomId}')`; mark `client.data.roomId`.
3. In parallel: `media.listProducers(roomId)` (failure ⇒ `[]`) and room row
   `{ status, creatorId, type }`.
4. `creatorStatus = presence.getStatus(room.creatorId)`.
5. `viewerCount = recountViewers(roomId)` (canonical recount — see helpers).
6. Chat backlog: `chat.conversationForRoom(roomId)`; `since` present →
   `getMessagesSince(convId, since)` else `getMessages(convId)`; emit **`chat:backlog`** to this
   socket only. Missing conversation is silently ignored.
7. **Producer replay / privacy gate**: if room is `public` AND creatorStatus ∈
   `['private_group','one_to_one']` AND the joiner is *not* the creator/staff
   (`isStaffOrCreator`) → skip the replay (viewers get the paused privacy state). Otherwise
   emit `rtc:newProducer { roomId, producerId, kind }` per producer **to this socket only**.
8. Emit `stream:viewer-count { roomId, count }` to `room:{roomId}`.
9. Ack `{ ok:true, data: { roomStatus, creatorStatus, viewerCount } }`.

### Access control helpers

`canAccessRoom(userId, roomId)` — ordered:
1. missing ids → false; 2. `reports.isBanned(userId)` → false; 3. room lookup:
   creator-of-room ⇒ true · `type: public` ⇒ true · `tokenLedger` entry with
   `reason: 'group_room', refType: 'room', refId: roomId` ⇒ true · `callBooking`
   `status ∈ [booked, joined]` whose `call.roomId = roomId` ⇒ true;
4. fallback: treat roomId as a **`PrivateSession` id** — participant ⇒ true, else false.

`canProduce(userId, roomId)` — for a real room: only `room.creatorId === userId`. For a
session id: session must be `in_progress`, and both creator **and viewer** may produce.

`isStaffOrCreator(userId, role, creatorId)` — creator match, or role `admin|moderator`.

### The privacy gate in `rtc:consume`

Loads room `{ type, creatorId }`; if `type === 'public'` and `presence(creatorId)` ∈
`['private_group','one_to_one']` and requester is not staff/creator → err(**`creator_busy`**).
This is layer 2 of the privacy invariant (layer 1 = SFU producers paused; layer 3 = reconciler).

### `setPaused(client, roomId, paused)` behind `rtc:pause` / `rtc:resume`

1. `canAccessRoom` and `room.creatorId === userId` (creator only) — else `'unauthorized'`.
2. `media.setPaused(roomId, paused)` (bulk SFU producer pause).
3. `prisma.room.update({ status: paused ? 'paused' : 'live' })`.
4. Emit `stream:paused` | `stream:resumed { roomId }` to `room:{roomId}`.
5. On resume: `fanoutProducers(roomId)` — re-announces `rtc:newProducer` for every producer so
   viewers rebuild their generation.

### Chat pipeline (`onChat`)
`hasRoom` → `reports.isBanned(userId)` → `'moderated'` → `reports.isMutedInRoom` → `'muted'` →
creator `wordFilters` → `RegExp` replaces matches with `***` → `chat.sendMessage(...)` (which
emits `InternalEvent.ChatMessage` → socket `chat:message`).

Moderation action: only the room creator or staff; only actions `warn`/`mute`; target cannot be
the creator. Emits `moderation:notice` to `user:{target}` and a synthetic system `chat:message`
("A participant was muted/warned by the host.").

Gifts: `key = idempotencyKey ?? '{userId}:{roomId}:{giftId}:{Date.now()}'` → `gifts.send` →
ack `{ ok, balance }`; fan-out `gift:received` comes from `InternalEvent.GiftSent`.

### Canonical viewer count (`recountViewers`)
- Room missing → `null` (skip broadcast).
- `server.in('room:{id}').fetchSockets()` and count sockets whose `userId !== room.creatorId`.
- **Writes `Room.currentParticipants`** — the gateway is the sole writer of this column.
- Emits `stream:viewer-count { roomId, count }`.
- Called on join, leave, disconnect, and via `InternalEvent.ViewerCount`.

### InternalEvent → socket fan-out (`@OnEvent`)

Every internal bus event is translated (mapping table and payload shapes in
`06-data-and-events.md`). Highlights:
- `stream.started` → `stream:started` to `room:{id}` + `discovery` (payload includes the
  serialized room via `streams.get(roomId)`, `null` on failure).
- `stream.ended` / `stream.stopped` → `stream:ended`, plus a creator-directed `stream:stopped`
  to `user:{creatorId}` with the message `'Your stream was stopped by our team.'`.
- `creator.status-changed` → `presence:update` (to `creator:{id}`, `user:{id}`, `discovery`)
  AND `creator:mode { roomId, status }` to the creator's public room when it is live/paused;
  if new status is `live` it also emits `stream:resumed` + `fanoutProducers`, otherwise
  `stream:paused`.
- `session.*` / `private-group.*` / `gift.sent` / `chat.message` → direct user/room emits
  (`session:incoming`, `session:accepted`, `session:tick`, `private-group:announced`, …).
- `session.tick` is sent **to both parties** `user:{viewerId}` and `user:{creatorId}`.

---

## 2. `streams.service.ts` — `StreamsService`

Schedules two in-process loops on module init (cleared on destroy):
- `activateDueGroups()` every **10 s**
- `recoverRooms()` every **30 s** (Redis lock `lock:reconcile`, EX 25, NX)

### `create(userId, input { title?, description?, categoryId?, language?, type?, priceTokens? })` — one-click GO LIVE

1. **Idempotent re-entry**: existing own `public` room `status ∈ [live, paused]` ⇒ just return
   `get(id)` (no second room).
2. Non-creator role → `403 'Only creators can start a stream.'`.
3. Presence conflict: `presence.getStatus(userId) !== 'offline'` → look for an active
   private/paid group room or an `in_progress` session; if either exists →
   `409 'Cannot start a stream while you are in another session ({status}).'`; otherwise
   `presence.clearStale(userId)` (self-heal drift).
4. Defaults: `title = input.title?.trim() || '{profileName} is live' | 'Live now'`;
   `language` falls back to the profile's first language.
5. `room.create({ type: 'public', status: 'live', startedAt: now, priceTokens: 0, … })`.
6. `conversation.create({ type: 'room', roomId })` — room chat exists from second zero.
7. `media.createRouter(room.id)` — **failure rolls the room back to `cancelled`** and throws
   `502 'Could not start media server for this stream.'`.
8. `roomParticipant.upsert` (role creator, `leftAt: null`).
9. `presence.setStatus(userId, 'live', room.id)` (DB → Redis → `creator.status-changed`).
10. `events.emit(InternalEvent.StreamStarted, { roomId })` → gateway emits
    `stream:started` to `room:{id}` + `discovery`.

### Join / purchase / leave

`join(userId, id)`:
1. room missing → `'Room not found.'`; status ≠ `live` → `'This stream is not live.'`.
2. Paid types + not creator: `hasPurchased` false → `402 'Purchase required to join this room.'`.
3. `participantLimit > 0 && currentParticipants >= limit` → `409 'This room is full.'`.
4. `roomParticipant.upsert` (`@@id([roomId, userId])`, role `viewer`).
5. `viewCount` +1 **only** for brand-new or returning participants; `lastOpenedAt` always.

`purchase(userId, id, idempotencyKey?)`:
- creator buying own room ⇒ `{ ok, purchased: true, balance }` (no charge).
- only `paid_group` / `private_group` with `priceTokens > 0` are purchasable.
- key default `room_purchase:{roomId}:{userId}` → `ledger.transfer(viewer, creator, price,
  { reason: 'group_room', refType: 'room', refId })`.
- `private_group` with `parentRoomId` → emit `PrivateGroupJoined`.
- Returns `{ ok: true, purchased: true, balance }`.

`leave(userId, id)` — stamps `leftAt` on the open participant row. `{ ok: true }`.

### Private groups (`createGroup` / scheduler)

`createGroup(creatorId, parentRoomId, { priceTokens, schedule, leadMinutes? })`:
- owner + parent-live checks; presence must be exactly `live`.
- `leadMinutes` clamp [1,15]; `scheduledForAt = now + lead` when `schedule`.
- `room.create({ type: 'private_group', parentRoomId, title: '{parent} — Private group', status: scheduled ? 'scheduled' : 'live' })` + conversation.
- Immediate group: router + `liveMode.enterPrivate(creatorId, 'private_group', groupId)`.
- Emits `PrivateGroupAnnounced { groupId, roomId(parent), priceTokens, scheduledForAt }` to
  the public room → studio banner + viewer `private-group:announced`.

`activateDueGroups()` (10 s): scheduled rooms past `scheduledForAt`, Redis lock
`lock:group-activate:{id}` EX 60 NX → `activateGroup(id)`: cancel if parent gone/router fails;
else `status: 'live'`, `enterPrivate`, emit `PrivateGroupStarted`.

### End — `end(userId, id)` and `DELETE /streams/:id`

1. Owner check → `'Only the creator can end this stream.'`.
2. `isGroup = type === 'private_group' && parentRoomId`.
3. Group update `status: 'ended'`, `endedAt`, `currentParticipants: 0`; participants stamped.
4. `media.closeRouter`, `redis.del('room:{id}:viewers')` (legacy key).
5. Emit `stream.ended { roomId }`.
6. Group ⇒ `liveMode.exitToPublic` (public resumes + producer re-fanout).
   Root stream ⇒ `endActiveChildGroups(id)` + `presence.revertToBase(userId)`.

`endActiveChildGroups(parent)`: scheduled children → `cancelled`, others → `ended`;
closeRouter for non-scheduled; emit `PrivateGroupCancelled` to the parent for each child
(the parent's fan session resumes as soon as the last child ends).

### The self-healing reconciler (`recoverRooms`, every 30 s)

Redis-locked (`lock:reconcile`), then three passes, exceptions swallowed:

| Pass | Detects | Action |
|---|---|---|
| `recoverPrivateLeaks` | public rooms live/paused while creator status ∈ `private_*` | guarded flip `live→paused` + SFU `setPaused(true)` |
| `recoverPausedPublics` | public `paused` rooms whose creator status is `live` | flip `paused→live` + SFU `setPaused(false)` + presence re-set |
| `recoverOfflineCreators` | live/paused public rooms whose creator presence is `offline` | **liveness probe**: `media.listProducers` (count 0, or API call fails ⇒ −1) ⇒ `endStaleRoot`; for paused rooms first checks live/paused child groups and their producers |

`endStaleRoot(roomId)`: guarded `ended` update + participants + `closeRouter` +
`StreamEnded` + `endActiveChildGroups`.

Rationale: the API process (or the SFU) crashing mid-broadcast no longer leaves zombie "live"
rooms. Presence is the heartbeat proxy; SFU producer listing is the media proxy.

### Discovery (abbreviated — full params in `streams.controller`)
`live()`, `discover(query)` (filters + sorts: `viewers` | `trending` — score =
`currentParticipants*2 + joinsLastHour + (giftCountLastHour + ceil(sumTokens/10))` — |
`newest` | `price_low` | `price_high`; page 20, cursor `{ id }`), `trending()`,
`recommendations()`, `homeSections()`, `categoryStreams()`, `searchFilters()`, `search()`,
`categoryFeed()`, `liveNow()` (block-aware), `participants(id)`,
`mediaCapabilities(id)` (only for `live` rooms; otherwise `ROOM_NOT_LIVE`).

---

## 3. `sessions.service.ts` — 1:1 private sessions (voice/video)

State: `billing = Map<sessionId, { interval, tickCount }>`.
`onModuleInit` orphan sweep: every `in_progress` session → `ended` + closeRouter +
`exitToPublic` (crash of the API process can, at worst, end calls and refund nothing since
debit-ticks were idempotent and applied).

### Status machine
`requested → in_progress` (accept) · `→ declined` · `→ cancelled` · `in_progress → ended` (terminal).

### `request(viewerId, creatorId, type 'voice'|'video')`
Orders of guards: not self · rate exists in `CreatorRates` (`RATES_NOT_FOUND`) · creator has a
public room live/paused (`ROOM_NOT_LIVE`) · `balance >= rate` (`INSUFFICIENT_BALANCE`, 402).
Creates `PrivateSession status: requested`, notifies creator, emits `session.requested` →
socket `session:incoming` to `user:{creatorId}`.

### `accept(creatorId, id)` — the 13-step ignition (see doc 03 flow D for the diagram)

Key detail: **`mediasoupRoomId = id`** — the session *is* the mediasoup room. Then:
`status: in_progress`, `startedAt`, `liveMode.enterPrivate(creatorId, 'one_to_one', id)`
(public room pauses), `startBilling`, emits `SessionTick` (tokens 0, live viewer balance),
`SessionAccepted`, `CreatorInCall`, plus notification to viewer.

### Billing engine

- `startBilling`: `setInterval(tick, 60_000)`; stored `{ tickCount, interval }` in the Map;
  no-op if a timer already exists.
- `tick` order:
  1. session not `in_progress` → `stopBilling` (sessions that ended elsewhere stop charging).
  2. `balance < rate` → emit `session.low-balance`, then **auto-end the session** via
     `this.end(viewerId, sessionId)`.
  3. `tickCount += 1`; `ledger.transfer(viewer, creator, rate,
     { reason: 'private_session', refType: 'session', idempotencyKey: 'tick:{sessionId}:{n}' })`
     — double-entry, replay-safe.
  4. If `!result.replayed` → `sessionBillingTick.create` (audit row).
  5. Emit `SessionTick { tokens: rate * tickCount, balance }` → `session:tick` to both users.

Reconnect-consistency: the tick ledger is replay-tolerant — if the API restarts, `tickCount`
restarts at 1 but the idempotency key makes the transfer a replay, and the DB tick row is not
duplicated.

### `end(userId, id)` (participant either side; idempotent)
`stopBilling` → `durationSec = max(1, (endedAt-startedAt)/1000)` → sum `SessionBillingTick` →
`status: ended, totalTokens` → `closeRouter` → complete matching live `ScheduledCall` →
`exitToPublic` (if it was `in_progress`) → emit `session.ended` (+ `creator.call-ended`).

`reconnect(userId, id)`: idempotently re-creates the router (e.g. SFU restart) and returns
`{ ok, routerRtpCapabilities? }`.

### REST (`sessions.controller`, class-level JWT)
`POST /sessions`, `GET /sessions`, `GET /sessions/:id`,
`POST /sessions/:id/accept|decline|cancel|end|reconnect`.

---

## 4. `calls.service.ts` — scheduled calls

`ScheduledCall { mode: 'one_to_one'|'group', kind: 'voice'|'video', pricePerMinTokens,
entryTokens, durationMin (5–240, def 15), maxSeats (1:1 forced 1; group clamp [2,100] def 10),
scheduledAt, status, sessionId?, roomId? }`. Sweep every 60 s under
`lock:calls-reconcile` EX 25 NX: live group calls whose creator is no longer in
`private_group` presence get `teardownGroupRoom`.

- `create/update/cancel` — creator-only slot management; cancels refund all active bookings.
- `book(viewerId, callId)` — Redis NX serialization `lock:call-book:{callId}` EX 10
  (prevents overselling the last seat); seat count check; prepaid group entry via
  `ledger.debit` key `call:{callId}:book:{viewerId}:{chargeSeq}` (chargeSeq increments per
  re-charge so retries are idempotent); booking → `booked`; notify creator.
- `unbook` / `refundBooking` — `ledger.credit` key
  `call:{callId}:refund:{viewerId}:{chargeSeq}`; refund failures logged, not thrown; booking
  → `refunded` or `cancelled`.
- `start(creatorId, callId)` — the fusion point:
  - **1:1**: create `PrivateSession` (`status: requested`, `ratePerMinTokens` from the slot) →
    **delegate to `sessions.accept`** (full accept pipeline: router, presence private, billing,
    Accepted/InCall events) → call `status: live`, `sessionId`.
  - **group**: `room.create({ type: 'private_group', participantLimit: maxSeats + 1 })` →
    conversation → router → `enterPrivate` → call `status: live, roomId` → bookings flip to
    `joined`, each notified "`{title}` is live — join now."
- `end(creatorId, callId)` — 1:1 delegates `sessions.end`; group → `teardownGroupRoom(roomId)`
  + `exitToPublic` → `completed`.
- `join(viewerId, callId)` — requires a booked/joined seat; returns
  `{ mode, kind, sessionId, roomId }` telling the client which page to open.

Booking machine: `booked → joined | refunded | cancelled`.

---

## 5. The mode machine & presence

### `live-mode.service.ts`
`enterPrivate(creatorId, mode, targetRoomId)`:
1. already in `mode` → no-op (idempotent).
2. guarded `updateMany` public rooms `live → paused` (where clause is part of the write).
3. if anything paused → SFU `setPaused(publicRoom.id, true)` (best-effort, errors ignored).
4. presence flip **last**, to `mode`, pointing at `targetRoomId`.

`exitToPublic(creatorId, _mode)`:
1. find the public room in `[live, paused]`.
2. guarded `paused → live` (never resurrects ended); SFU `setPaused(false)`; presence → `live`.
3. no public room ⇒ `presence.revertToBase` (presence gate deliberately skipped so crash
   recovery also works).

### `presence` module (`PresenceService`, `@Global`)
- Storage: DB `CreatorProfile.presence` is authoritative; Redis `presence:{userId}` is a
  90 s TTL read cache.
- `setStatus` writes DB → cache → emit `creator.status-changed` (gateway fans `presence:update`
  + `creator:mode`).
- `heartbeat(userId)` rules: activity statuses (`live`,`private_group`,`one_to_one`) are
  re-cached as-is; self-heal against a live public room; `offline` may rise to `online` from
  `isAvailable`; never invents a live status from a paused room.
- `revertToBase` → `online` when `isAvailable`, else `offline`.
- `clearStale`: delete cache **first** (a stale cache could resurrect a cleared status), DB →
  `offline`.
- 30 s sweep: non-offline profiles with expired cache and no active room → `offline`.
  Rooms owned by the streams reconciler are skipped.

---

## 6. Chat & gifts services (brief)

- `ChatService`: `getMessages(conversationId, cursor?)` (50/page), `getMessagesSince`
  (backlog delta for `since` cursors, take 100 asc), `sendMessage` (creates row, bumps
  `lastMessageAt`, emits `chat.message`), `conversationForRoom(roomId)`.
- `GiftsService.send(senderId, roomId, giftId, idempotencyKey)`: gift must exist + active;
  creator must have `giftsEnabled` (`'This creator has disabled tips.'`); ledger key
  `gift:{key}`; `replayed` ⇒ early return (no duplicate gift row/emoji). Non-replay: `Gift`
  row (unique idempotencyKey, P2002 swallowed), public rooms also insert a `kind: 'gift'`
  chat message (JSON blob read back by the studio tipper panel), and emit `gift.sent` →
  socket `gift:received` (drives viewers' floating tip animations + top-tippers).
