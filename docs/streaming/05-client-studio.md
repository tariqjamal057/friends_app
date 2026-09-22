# 05 — Creator client (`apps/studio`)

## 1. `lib/useGoLive.ts` — the one-click ignition

```ts
useGoLive() → { goLive, starting, error }
```
`goLive()`: guard `if (starting) return` → `studioApi.createStream({})` — details (title,
language, category) are filled server-side from the creator profile →
`navigate('/live/{room.id}')` → `BroadcasterRoomPage` boots the broadcast engine.
Error path: message, `setError`, toast, `setStarting(false)` (on the success path `starting`
intentionally stays true — navigation unmounts).

## 2. `lib/liveSocket.ts` / `useSocket.ts` — same singleton pattern as web

`getLiveSocket` + `emitAck` (8 s ack timeout) + `joinLiveRoom`/`leaveLiveRoom`; auth token
refreshed on every reconnect attempt.

## 3. `broadcast/BroadcastContext.tsx` — the broadcast engine

`BroadcastProvider` wraps the whole app (socket connected once for the app lifetime).
`useBroadcast()` provides:

```
state · viewerCount · messages (primary room) · chatMessagesByRoom (per-room buckets)
chatRoomId (chat anchor) · activeRoomId · isPaused · switching · micEnabled/cameraEnabled
previewStream · remoteStream · error
start(roomId, {video?, chatRoomId?}) · switchTo(roomId, {video?, keepChat?}) · stop()
togglePause() · toggleMic() · toggleCamera()
sendMessage(content, roomId?) · joinChatRoom(roomId) · leaveChatRoom(roomId)
sessionRequest {sessionId, type} · clearSessionRequest · groupJoined {groupId, viewerId} · clearGroupJoined
```

### Refs (the engine's memory)
`deviceRef`, `sendTransportRef`, `localStreamRef`, `remoteStreamRef`,
`consumersRef (Consumer[])`, `recvTransportRef`, `activeRoomIdRef`,
**`chatRoomIdRef` — the chat anchor: "the media room and the chat room only ever coincide in
public mode"** (in a private group the chat stays anchored to the public room),
`extraChatRoomsRef (Set)` for secondary chat rooms (e.g. the parent room while in a group),
**`switchChainRef: Promise<void>`** — the serialized switch chain,
`stateRef/switchingRef/chatMessagesRef` mirrors for synchronous reads.

Chat bookkeeping: `chatCursor(roomId)` = last message id; `pushChatMessage` dedupes per
bucket, mirrors into the flat `messages` list only when the bucket is the anchor;
`mergeChatBacklog` dedupes + reverses + prepends; buckets persist across switches
(room re-entry in the session shows old messages).

### Global socket listeners (bound once)
Gates: `isLive() = stateRef !== 'ended'`, `inActiveRoom(roomId)`, `inChatRoom(roomId)`
(active, anchor, or extra rooms), `switchingRefNow()`.
- `connect` → if live: re-join active room (no cursor) + anchor (with cursor) + each extra room
  (with cursor, dedup via joined Set).
- `disconnect` → `reconnecting` (never from `ended`).
- `stream:paused/resumed`, `stream:ended`, `stream:viewer-count` — active-room-gated.
- `chat:message` / `chat:backlog` — routed to the correct room bucket via `inChatRoom`.
- `rtc:newProducer` — active room only → `consumeProducer`.
- `session:incoming {sessionId, type}` → `sessionRequest` banner; `session:cancelled` clears it.
- `private-group:joined {groupId, viewerId}` → `groupJoined` notice (creator learns someone paid).

### Media primitives
- `ensureDevice(roomId)` — `new Device()` + ack `rtc:getRouterRtpCapabilities` +
  `device.load`; reused across rooms (a device is room-independent).
- `ensureStream(video)` — reuse `localStreamRef` if present (no re-prompt of permissions);
  secure-context guard (same HTTPS/`chrome://flags` message as web); **one retry after 350 ms**
  — the console page pre-warms the camera and releases it on unmount; a start that races that
  release gets rejected by the OS.
- `createSendTransport(roomId, device)` — ack `rtc:createTransport {direction:'producer'}` →
  `createSendTransport`; wires `connect` → `rtc:connectTransport` and `produce` →
  `rtc:produce { kind, rtpParameters }` (ack `{ id: producerId }`).
- `ensureRecvTransport / consumeProducer` — mirrored from web (single recv transport, shared
  producers produce `remoteStream` for watching own room or consumed session video).

### `attachRoom(roomId, video, keepChat, chatRoomId)` — the serialized core
Staged (`stage` var for error reporting), with commit-then-swap and rollback:

1. **Re-entry fast path**: same room and a live send transport → just restore preview.
2. `nextChatRoom = keepChat && prevRoom ? prevRoom : (chatRoomId ?? roomId)`;
   reset chat when the anchor changes; `setSwitching(true)`; flush messages/viewerCount.
3. stage `device` → stage `media` → stage `join` (`joinLiveRoom(roomId, cursor)`, seed
   viewerCount from snapshot) → stage `transport` (create fresh) → stage `produce`
   (skip the video track when `!video`).
4. **Commit**: clearRemote consumers; close the old send transport; leave the old room only
   when not needed as chat anchor/extra room; finale sets `chatRoomIdRef`, `activeRoomIdRef`,
   and derives state from the join snapshot (`ended | paused | live`) — not from stale state.
5. **Rollback** (catch): close the drafted transport; if we joined a half-new room, acked
   `leaveLiveRoom`; `setError`; state falls back to previous-room `'live'` (or
   `'reconnecting'` on fresh boot); rethrow. `finally` → `setSwitching(false)`.

`enqueueAttach` chains every call onto `switchChainRef` — a **serialized mode-switch queue**
(public → group → session → …). Failures keep the chain healthy (`.catch` eats the rejection)
but still propagate to the direct caller through the returned promise.

`start(roomId, opts)` and `switchTo(roomId, opts)` are thin parameterizations of
`enqueueAttach`.

### `stop()`
Ordered: acked leaves (active/chat anchor/each extra) → close send transport → clearRemote →
stop local tracks → clear preview → null device/active room → clear chat buckets →
`setState('ended')`. Provider unmount only releases media (socket persists app-wide).

### Controls
- `togglePause()` — optimistic phase change (unless ended) + unacked `rtc:pause`/`rtc:resume`
  `{ roomId }` to the active room (server sets status + `stream:paused/resumed`).
- `toggleMic/toggleCamera` — flip `track.enabled` (mediasoup producers keep running; no SFU
  pause needed).

## 4. `pages/BroadcasterRoomPage.tsx` — the broadcast desk (`/live/:roomId`)

- Boot: on room loaded → `start(roomId, { video: true })` once (`bootstrappedRef`).
- Telemetry: LIVE/PAUSED/PRIVATE GROUP badge, elapsed timer (1 s setInterval on `startedAt`),
  viewer count from `stream:viewer-count`, tipper panel aggregated from
  `chat` messages with `kind === 'gift'` (JSON content `{ senderName, amountTokens }`).
- **Groups**: `startGroup(schedule)` → `studioApi.createGroup(roomId, { priceTokens:
  price ?? rates?.groupRoomPriceTokens ?? 100, schedule })` → immediate ⇒ URL handoff
  `navigate('/live/{group.id}')` (backend already paused the public room); scheduled ⇒ refresh.
  `endGroup()` → `studioApi.endStream(groupId)` → navigate back to parent (backend resumes
  public + `fanoutProducers`); `cancelGroup` only pre-activation. Socket listeners
  `private-group:announced|started|cancelled` refresh the strip.
- **Sessions**: banner from `sessionRequest` → Accept (`studioApi.acceptSession`) →
  navigate `/live/:roomId/session/:sessionId`; Decline → `declineSession`.
- Chat tabs (public/group) using the context's per-room buckets; parent room joined as an
  extra chat room while broadcasting in a group (`joinChatRoom(parentRoomId)`).

## 5. `pages/SessionCallPage.tsx` — creator 1:1 (`/live/:roomId/session/:sessionId`)

Effect on load: `switchTo(sessionId, { video: session.type === 'video' })` — **the sessionId is
the broadcast target room**; the serialized chain tears down the public production and
reproduces tracks in the session router (only member besides the viewer).
Socket: `session:ended` → navigate back to `/live/:roomId` (or `/`);
`session:tick { sessionId, tokens, balance }` → live earnings + viewer balance banner
(gated on sessionId); `session:low-balance` warning. `endCall` → `studioApi.endSession`.

## 6. Other studio pages

- `ConsolePage` (`/`): pre-warm camera preview, go-live card (`useGoLive`), live rooms list.
- `SessionsPage`, `SchedulePage`: rates, requests, scheduled calls (`callsApi.mine` etc.).
