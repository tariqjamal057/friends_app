# 03 — End-to-end flows (sequence diagrams)

Notation: **[S]** = Socket.IO event, **[R]** = REST call, **[M]** = internal API→SFU HTTP.
Server internals annotated step-by-step. Companion docs: `02` for server functions, `04`
(viewer hooks), `05` (creator engine).

---

## A. Create a session — creator GO LIVE (public broadcast)

```mermaid
sequenceDiagram
  autonumber
  participant S as Creator (studio SPA)
  participant API as NestJS API
  participant SFU as media service
  participant DB as Postgres/Redis
  participant W as Viewers (web)

  S->>S: useGoLive.goLive() — POST once (guard `starting`)
  S->>API: [R] POST /api/v1/streams  {title?...}
  API->>API: StreamsService.create()
  Note right of API: idempotent re-entry; role=creator;<br/>presence-conflict check (own group/session?)
  API->>DB: room.create(public, live) + conversation
  API->>SFU: [M] POST /rooms/:id/router  (createRouter)
  Note right of SFU: lazily creates RoomState + Router
  API->>DB: roomParticipant.upsert(creator) · presence.setStatus(live)
  DB-->>API: creator.status-changed → InternalEvent
  API-->>W: [S] stream:started {roomId, room} (room:{id} + discovery)
  API-->>S: 200 { room }
  S->>S: navigate('/live/:roomId') → BroadcasterRoomPage
  S->>API: broadcast.start(roomId) — see doc 05
```

Server detail (steps 3–7 of `StreamedService.create`): step order is
**room row → conversation → router → participant → presence → InternalEvent**. Router failure
rolls the room back to `cancelled` with `'Could not start media server for this stream.'`.

Creator ignition (inside page, via `BroadcastContext.start`):

```mermaid
sequenceDiagram
  autonumber
  participant C as Creator page
  participant API as EventsGateway
  participant SFU as media service
  C->>API: [S] rtc:getRouterRtpCapabilities {roomId}  (ack)
  API->>SFU: [M] POST router → capabilities
  C->>C: device.load({routerRtpCapabilities})
  C->>C: getUserMedia({video:true, audio:true}) (1 retry after 350 ms)
  C->>API: [S] rtc:createTransport {roomId, direction:'producer'}
  API->>SFU: [M] POST transports → {id, iceParameters, iceCandidates, dtlsParameters, iceServers}
  C->>C: device.createSendTransport(params)
  C->>API: [S] rtc:connectTransport {roomId, transportId, dtlsParameters}
  C->>API: transport.produce({track}) → 'produce' request → [S] rtc:produce {kind, rtpParameters}
  API->>SFU: [M] POST transports/:tid/producers → producerId
  API-->>C: ack {id: producerId}  (also broadcast rtc:newProducer → room)
```

---

## B. Viewer joins a live public room

```mermaid
sequenceDiagram
  autonumber
  participant V as Viewer page (LiveRoomPage)
  participant API as API
  participant SFU as SFU
  V->>V: discover grids (useLivePreview renders muted thumbnails)
  V->>API: [R] POST /streams/:id/join   (participant row, viewCount++)
  V->>V: mount useLiveRoom(roomId) → phase 'connecting'
  V->>API: [S] rtc:getRouterRtpCapabilities
  V->>V: device.load(...)
  V->>API: [S] stream:join {roomId, since?}
  Note right of API: canAccessRoom → join room socket<br/>listProducers + room + creatorStatus + recount<br/>chat:backlog (or since-delta) → replay gate
  API-->>V: ack { roomStatus, creatorStatus, viewerCount } + chat:backlog
  API-->>V: [S] rtc:newProducer per live producer (replay)
  API-->>V: [S] stream:viewer-count {roomId, count}
  loop per producer
    V->>API: [S] rtc:createTransport {direction:'consumer'}
    V->>API: transport 'connect' → [S] rtc:connectTransport
    V->>API: transport 'consume' → [S] rtc:consume {producerId, rtpCapabilities}
    V->>V: stream.addTrack(consumer.track) → rebuildDisplayStream → <VideoPlayer>
  end
```

Join snapshot atomicity: the *snapshot dispatch* sets roomStatus + creatorMode + viewerCount
from one ack, then the producers already drained during setup (`pendingProducersRef`) get
consumed. If `rtc:newProducer` arrives before the Device is loaded, it is queued.

Privacy path while creator is in a private engagement: join ack still succeeds, but producer
replay is skipped and `rtc:consume` would fail with `creator_busy`; the page shows the
"hosting a private call / group" overlay instead of video.

Reconnection ladder (viewer): socket `disconnect` → phase `reconnecting`; socket `connect` →
full `runSetup()` (bounded: attempts ≥5 stop; backoff `min(8000, 1000*attempts)`).
`stream:paused` → tear generation + phase `paused`; `stream:resumed` → phase `live` +
**quiet** rebuild; `stream:ended` → tear + `ended`; `creator:mode` ≠ live → tear + overlay.

---

## C. Paid room / private group purchase flow

```mermaid
sequenceDiagram
  autonumber
  participant V as Viewer
  participant C as Creator studio
  participant API as API
  participant DB as Ledger
  C->>API: [R] POST /streams/:id/group {priceTokens, schedule?, leadMinutes?}
  API->>DB: room.create(private_group, parentRoomId, scheduled|live)
  API->>API: (immediate) router + enterPrivate('private_group') → public pauses
  API-->>V: [S] private-group:announced {groupId, roomId, priceTokens, scheduledForAt}
  V->>API: [R] POST /streams/:id/purchase  (key room_purchase:{id}:{userId})
  API->>DB: ledger.transfer(viewer→creator, price, reason group_room)
  note right of DB: idempotent — replay returns balance only
  API-->>V: { ok, purchased, balance } → navigate /live/:groupId
  V->>API: [S] stream:join {roomId: groupId} → canAccessRoom passes via tokenLedger
```

Scheduled variant: `activateDueGroups()` (10 s scheduler, Redis lock `lock:group-activate:{id}`)
flips `scheduled → live` when due, calls `enterPrivate`, emits `private-group:started`.
Cancellation (`DELETE /streams/:id/group/:groupId`) only before activation; emits
`private-group:cancelled` to the parent room.

Join-time gates (server): `canAccessRoom` accepts via ledger `group_room` entry; `join` REST
enforces purchase (402) and `participantLimit` (409 `'This room is full.'`).

---

## D. 1:1 private session (voice/video) — the full lifecycle

```mermaid
sequenceDiagram
  autonumber
  participant V as Viewer web
  participant C as Creator studio
  participant API as API
  participant SFU as SFU

  V->>API: [R] POST /sessions {creatorId, type:'video'}
  Note right of API: guards: rate set · creator live · balance ≥ rate (402)
  API-->>C: [S] session:incoming {sessionId, type, viewerId}
  C->>API: [R] POST /sessions/:id/accept
  API->>SFU: [M] POST /rooms/:sessionId/router    ← sessionId IS the mediasoup room
  API->>API: session → in_progress · liveMode.enterPrivate('one_to_one')
  Note right of API: public room live→paused (guarded) + SFU bulk pause + presence one_to_one
  API->>API: startBilling(60 s interval)
  API-->>V: [S] session:accepted · session:tick {tokens:0, balance}
  API-->>C: [S] creator:in-call (room shows private banner)
  V->>V: navigate /session/:kind/:sessionId → useCall(sessionId)
  C->>C: SessionCallPage → broadcast.switchTo(sessionId, {video})
  Note right of C: serialized switch chain tears down public send transport,<br/>joins sessionId room, produces tracks there

  loop every 60 s
    API->>API: tick() — ledger.transfer 'tick:{sessionId}:{n}' (idempotent double-entry)
    API-->>V: [S] session:tick {tokens: rate*n, balance}
    API-->>C: [S] session:tick
    opt balance < rate
      API-->>V: [S] session:low-balance
      API->>API: sessions.end(viewer-side) — call cut
    end
  end

  alt creator accepts but is busy
    API-->>V: [R] 409 'Cannot accept a session while you are in another mode (...)'
  end

  V or C->>API: [R] POST /sessions/:id/end
  API->>API: stopBilling · durationSec · Σticks → totalTokens
  API->>SFU: [M] POST /rooms/:sessionId/close
  API->>API: liveMode.exitToPublic → public live + SFU resume + producer re-fanout
  API-->>V: [S] session:ended → navigate /session/:id/summary
  API-->>C: [S] session:ended + creator:call-ended → navigate back to /live/:roomId
```

Both sides **produce AND consume**: the viewer uses `useCall` (its own mic/cam via `getUserMedia`
+ send transport), the creator reuses the same `BroadcastContext` machinery pointed at the
session room (`switchTo(sessionId)`).

Billing safety: idempotency key per ordinal tick → replay-safe across API restarts; the boot
orphan sweep ends any dangling `in_progress` session; `SessionBillingTick` rows are the
audit/tamper trail; the tick payload carries the *cumulative* tokens (`rate * tickCount`).

---

## E. Leave / end / reconnect paths

### Viewer leave
Unmount → `leaveLiveRoom` ack `stream:leave` → server recount → `stream:viewer-count`;
abrupt disconnect → `handleDisconnect` recount. Generation teardown closes transport
(consumer `@close` removes it server-side in the SFU).

### Creator end (root)
`DELETE /streams/:id` (or studio "End" button: `studioApi.endStream` + `stop()`):
`status: ended` → closeRouter → `endActiveChildGroups` → `presence.revertToBase` →
`stream.ended` → discovery removal + web `stream:ended` (pages tear down, viewers see
"ended" phase).

### Creator end (child group)
`DELETE /streams/:id` on the group room → `exitToPublic` → public `stream:resumed` +
`fanoutProducers`; studio navigates back to `/live/:parentRoomId` and its boot logic
re-attaches to the public room through `switchTo`.

### Crash recovery (nobody says goodbye)
The 30 s `recoverRooms()` reconciler detects: private-mode leaks (public still live),
paused publics with a live presence, and dead rooms (creator offline + SFU producer probe
empty) and finalizes them; sessions end via boot sweep; group calls via calls sweep; scheduled
groups activate via the 10 s scheduler. Presence heartbeat self-heals status drift.

### Session reconnect
`POST /sessions/:id/reconnect` re-creates the SFU router (SFU restart scenario) and returns
fresh `routerRtpCapabilities`; the client's `useCall` retry ladder (3 attempts, no retry when
permission was denied) rebuilds the pipeline.
