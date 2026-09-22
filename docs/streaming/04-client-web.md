# 04 — Viewer client (`apps/web`)

All realtime code runs on **one shared authenticated Socket.IO singleton** per app
(`lib/liveSocket.ts`), never disconnected by route changes. State shape:
`ConnectionState = 'connecting' | 'live' | 'paused' | 'reconnecting' | 'ended'`.

## 1. `lib/liveSocket.ts` — the socket singleton

```ts
getLiveSocket(): Socket          // io(VITE_SOCKET_URL, { transports:['websocket','polling'],
                                 //   auth: cb({ token: tokenStore.getAccess() }) })
emitAck<T>(socket, event, payload, timeoutMs = 8000): Promise<T>   // ok/data/error contract
joinLiveRoom(roomId, since?) → Promise<RoomSnapshot>   // 'stream:join'
leaveLiveRoom(roomId) → Promise<void>                  // 'stream:leave', silent best-effort
```

- `auth` callback runs on **every** connect/reconnect → refreshed tokens are always used.
- `emitAck` resolves only on `res.ok && res.data !== undefined`; a timeout rejects
  `'{event} timed out'`; server error string surfaces as rejection.

```ts
interface RoomSnapshot { roomStatus: string | null; creatorStatus: CreatorStatusLike | null; viewerCount: number }
```

## 2. `lib/liveSession.ts` — the reducer + cross-route chat cache

State: `{ phase, creatorMode, viewerCount, messages, topTippers, tips }`.
Caps: `MESSAGE_CAP 200`, `TOP_TIPPERS_CAP 5`, `TIP_FEED_CAP 12`.

Actions and semantics:
- `snapshot` — maps snapshot into phase (`paused`/`ended|cancelled`→ended/live, sticky via
  `nextPhase`) + normalized `creatorMode` (`normalizeCreatorMode`: unknown/`live`/`online`
  ⇒ `'live'`) + viewerCount.
- `phase` — `nextPhase` (once `ended`, always `ended`).
- `creatorMode` — normalized; `viewerCount` — clamped ≥ 0.
- `message` — dedupe by id, append, cap.
- `backlog` — dedupe vs existing, reverse (correct ordering), prepend, cap.
- `tip` — FIFO feed + top-tippers upsert (accumulate `totalTokens` by `senderId`, sort desc).
- `tipExpired` — remove a floating tip by key after animation.

Chat cache: `Map<roomId, Message[]>`, LRU-ish limit 8 rooms — lets navigation between rooms
render instant history and build the `since` cursor for the next `stream:join`.

## 3. `lib/useLiveRoom.ts` — the viewer consumption pipeline

`useLiveRoom(roomId) → LiveRoomState`: `{ state, viewerCount, messages, sendMessage,
sendGift, topTippers, tips, expireTip, creatorMode, groupNonce, groupInvite,
clearGroupInvite, sessionEvent, clearSessionEvent, stream }`.

### Main effect (`[roomId]`) — setup timeline
1. Dispatch `connecting`; `socket = getLiveSocket()`; fresh `deviceRef = null`.
2. `teardownGeneration()` — close every consumer → every transport → clear unmute handlers →
   `stop()` each track → `setStream(null)` → clear pending/dangling templates. Per-connection
   "generation" bag (`genRef`) makes clean rebuilds trivial.
3. `runSetup({ quiet })`:
   - `teardownGeneration()`; unless quiet → phase `connecting`.
   - `new Device()` (a **loaded** device cannot reload → always fresh per generation).
   - ack `rtc:getRouterRtpCapabilities` → `device.load`.
   - read chat cache → `since` = newest cached id.
   - `joinLiveRoom(roomId, since)` → dispatch `snapshot` (atomic hydration + missed chat).
   - drained `pendingProducersRef` → `consumeProducer` each.
4. Bounded retry: on throw → phase `reconnecting`, retry after `min(8000, 1000*attempts)`,
   stop after 5 attempts.
5. Socket handlers (exact names): `connect` (reset attempts + full setup), `disconnect`
   (`reconnecting`), `stream:ended`, `stream:paused` (teardown), `stream:resumed` (phase live,
   **quiet** rebuild — join replay re-lists producers), `stream:error`, `stream:viewer-count`,
   `chat:message`, `chat:backlog`, `rtc:newProducer` (queue or consume now; dedupe via
   `pendingProducersRef.includes`), `creator:mode` (≠ live ⇒ **teardown** then mode — leaving a
   private engagement drops the pipeline instead of pausing), `creator:in-call` /
   `creator:call-ended` (mode `one_to_one`/`live`), `private-group:announced|started|cancelled`
   (bump `groupNonce` → page refetches groups; `groupInvite` banner), `session:accepted|declined`
   (modal "Join now" → `/session/{kind}/{id}`), `gift:received` (legacy payload guard,
   dispatch `tip`).
6. If socket already connected at mount → immediate `runSetup()`.
7. Cleanup: dispose → acked `leaveLiveRoom`, `.off` of all handlers, teardown generation.

### Per-producer consumption
```
rtc:createTransport {direction:'consumer'} → device.createRecvTransport
transport.on('connect') → ack rtc:connectTransport {transportId, dtlsParameters}
rtc:consume {transportId, producerId, rtpCapabilities} → transport.consume(params)
```
Each awaited step is guarded by a `disposed` ref. Track handlers `onunmute/onmute` simply
trigger `rebuildDisplayStream`.

`rebuildDisplayStream` track arbitration: per kind pick the first `readyState === 'live'`
track, preferring `!muted`; reuses the previous MediaStream when the selection is unchanged;
else builds a fresh `MediaStream([chosen])`. This exists specifically for the Chromium
"only the first video track of a stream ever renders" trap: zombies (muted, ended producers)
must never stay the first video track.

### Sending
- `sendMessage(content)` → fire-and-forget `chat:send { roomId, content, kind:'text' }`.
- `'sendGift'`'s `sendGift(giftId)` → ack `gift:send` → `{ ok, balance }`.

## 4. `lib/useCall.ts` — two-way 1:1 call

`useCall(roomId, { video }) → { state, error, muted, videoOn, remoteStream, previewStream,
toggleMute(), toggleVideo() }` — the viewer's side of `PrivateSession` (the "room" is the
sessionId).

`attemptCall()`:
1. bail when socket disconnected.
2. `teardownAll()`; `new Device()`.
3. ack `rtc:getRouterRtpCapabilities` → `device.load`.
4. ack `stream:join { roomId }` → `roomStatus === 'ended'` ⇒ state `ended`, abort.
5. Secure-context guard + `getUserMedia({ video: opts.video, audio: true })` → tracks stored
   by kind; `previewStream` shown in the self-view PIP.
6. ack `rtc:createTransport {direction:'producer'}` → `createSendTransport`; wire
   `connect` → `rtc:connectTransport`, `produce` → `rtc:produce` (ack → `{ id: producerId }`).
7. `await sendTransport.produce({ track })` per track; state → `live`.
8. Failure: state `reconnecting` unless ended; **skip retry on `NotAllowedError`** (permission
   denials are final); retry ≤ 3 with backoff `min(6000, 1000*attempts)`.

Remote: single recv transport reused (`ensureRecvTransport`), consume serialized on a
promise chain (`consumeChain`) to avoid duplicate SDP mids; new producer events feed
`consumeRemote`; `remoteStream.addTrack` renders progression.

Toggles flip `track.enabled` locally **and** `producer.pause()/resume()`.

Cleanup: `.off` handlers, acked leave, close producers/transports, stop tracks, clear preview.

## 5. `lib/useLivePreview.ts` — muted thumbnail consumer

For grids: one `Device`, one recv transport, joins with `stream:join` (no `since`), consumes
**video only** producers and renders `MediaStream([videoTrack])`. Deliberately minimal:
no chat, no counter, shared socket, cleanup closes only its transport and clears the stream.
Note: for each new producer it *replaces* the recv transport variable (old one stays until
unmount) — acceptable for preview use.

## 6. `lib/useStreamEvents.ts` — discovery subscription

Latest-handler pattern; binds `stream:started { room }` (forwards only truthy room),
`stream:ended { roomId }`, `presence:update`. Used by directory/discovery grids.

## 7. Pages wiring

- **`LiveRoomPage`** (`/live/:roomId`): `streamsApi.get/groups`, `usersApi.sessionRates`,
  gift catalog, related grid. Composite gating:
  `isGroupRoom = type ∈ {private_group, paid_group}` ·
  `mediaVisible = room && phase==='live' && (isGroupRoom || creatorMode==='live')`.
  Handlers: `joinGroup` (balance check → `streamsApi.purchase(group.id)` → navigate),
  `requestPrivate` (`sessionsApi.request(creatorId,'video')` after client-side
  balance/rate/mode checks; catches `INSUFFICIENT_BALANCE`/`ROOM_NOT_LIVE` ApiClientError
  codes), `sendGift` (socket ack; `'BALANCE'`-ish errors surfaced to the insufficient dialog),
  report per message, `Countdown` for scheduled groups, floating tips with scale tiers by
  amount, modals for group invites, session accept/decline (Join → session page), `GiftPicker`.
- **`PaidRoomPreviewPage`** (`/live/:roomId` for paid rooms pre-entry): price, "balance
  after", `streamsApi.purchase` → navigate into the room; insufficient ⇢ `/wallet/buy` link.
- **`SessionPage`** (`/session/:kind/:id`): `useCall(id!)` (sessionId as room), plus raw
  socket listeners `session:tick` (live balance/totalTokens header), `session:low-balance`
  (out-of-credit banner), `session:ended` (navigate to `/session/:id/summary`), end/reconnect
  buttons, `CallBalanceOverlay`, `CallTimer`, `CallControls` (camera toggle only for video).
- **`SessionSummaryPage`**: totals from the ends session payload.
- **`LiveDirectoryPage` / `DiscoverPage` / `LiveRoomCard`**: REST feeds + `useStreamEvents`
  updates + instant `useLivePreview` thumbs; wallet dialog global via `InsufficientBalanceDialog`.
