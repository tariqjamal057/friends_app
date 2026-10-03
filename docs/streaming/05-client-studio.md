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
- `ensureStream(video)` — reuse `localStreamRef` if present (no re-prompt of permissions; a dead
  adopted stream is discarded and re-grabbed, and an audio-only room disables the video track
  without re-enabling one the creator muted); secure-context guard (same HTTPS/`chrome://flags`
  message as web); **one retry after 350 ms** — absorbs a device still held by the tab being
  handed off from.
- `adoptStream(stream)` / `releaseStream()` — the pre-flight setup page opens camera + mic in one
  prompt and hands the capture over, so arriving in the live room never asks again; `releaseStream`
  gives the devices back if the creator backs out of "Go live now".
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

The page is two stacked surfaces with different jobs:

- **The deck** (always dark, both themes) — the creator is *performing*. `.studio-deck` is a
  3/2 CSS grid at `lg` filling the viewport under the topbar: the stage on the left, the chat
  column on the right. It never flips colour with the theme toggle, because video is judged
  against the surface around it and a creator mid-show should not watch the studio change
  under them.
- **"My Show Settings"** (`components/ShowSettings.tsx`, themed) — the creator is *tuning*,
  between shows. Six tabs, `?settings=`: My Details, My Show Controls, Feed, Extensions,
  Referral Program, Earnings.

Both axes live in the URL (`?chat=`, `?settings=`) so a reload or a shared link lands on the
same view.

### Deck components (`components/live/`)

| File | Role |
|---|---|
| `LiveStage.tsx` | video, the three status chips, the reconnect overlay, the bottom control bar |
| `StreamConsole.tsx` | stream health, sampled from `getStreamStats()` every 2 s |
| `LiveChatColumn.tsx` | the five chat tabs, the message list, the composer |
| `CreatorViewPanel.tsx` | the numbers a host steers by (viewers, tokens, follows, requests, goal) |
| `TipActivityPanel.tsx` | session tip ledger, distinct from chat because it does not scroll away |
| `StudioDock.tsx` | group control, kept on a slim bar under the stage |
| `StudioChatMessage.tsx` | role-tinted bubbles (free / moderator / VIP / creator) |

### Status chips

Viewers (`stream:viewer-count`), connection health, and today's tokens. The health chip pulses
green when healthy and amber while recovering — the only motion on the page, so the pulse
carries meaning.

### Stream console — measured, not decorated

`getStreamStats()` reads the live producer's `RTCRtpSender.getStats()`: `outbound-rtp` for
bytes, frame size and codec; the paired `remote-inbound-rtp` (the SFU's report back) for
packets lost and round-trip time. Bitrate needs two samples, so a ref holds the previous byte
count and the delta is divided by the elapsed time. **Every field is nullable** — a browser
that does not report a metric renders an em dash, never a fabricated zero, because a missing
stat must not read as a real problem. "Simulate reconnect" closes the socket engine for real,
so the recovery path is actually exercised.

### Chat tabs

Five, because a live show has five things competing for attention: **Tips** (session ledger),
**Group chat** (only while a private group is on air), **Public chat**, **Chat** (pending
private requests, badged), **Creator view** (the dashboard). The composer is hidden on the
non-chat tabs. The list follows the conversation: the effect scrolls to the bottom on mount,
on a `requestAnimationFrame`, and again after 250 ms, because late-loading images change
`scrollHeight` after the first pass.

### Role-tinted bubbles

`stream:join` returns a `participants` map (userId → `creator | moderator | vip | viewer`).
`vip` is derived from an active Fan Club membership rather than stored, so the same person can
read as a VIP in one room and a viewer in another; `moderator` comes from the existing
`RoomParticipant.role`. The server also **broadcasts `stream:participants` on every join** — a
snapshot alone would leave a creator showing late arrivals as plain viewers for the rest of
the session. An unknown role falls back to showing the sender's name, never a guessed badge.

### Chat backlog ordering (easy to regress)

The server replays the backlog **as part of `stream:join` and before the ack resolves**. So
`attachRoom` sets `chatRoomIdRef` *before* awaiting the join, because `inChatRoom` gates the
backlog handler on that ref and would otherwise discard the replay and open the room with an
empty chat. A failed join restores the previous anchor.

### Groups

`startGroup(schedule)` → `studioApi.createGroup(roomId, { priceTokens, schedule })` → immediate
⇒ URL handoff `navigate('/live/{group.id}')` (the backend already paused the public room);
scheduled ⇒ refresh. `endGroup()` → `studioApi.endStream(roomId)` → navigate back to the
parent (the backend resumes public + `fanoutProducers`, and the parent page's boot re-attaches
the pipeline). `cancelGroup` only pre-activation. Socket listeners
`private-group:announced|started|cancelled` refresh the strip.

Ending a group returns the creator to their public stream, which is a different intent from
"end stream" — so it gets its own control in the dock. The universal **End stream** lives in
`StudioShell` and targets `activeRoomId`, so it is correct both on the public room and inside a
group.

### Sessions

Banner from `sessionRequest` → Accept (`studioApi.acceptSession`) → navigate
`/live/:roomId/session/:sessionId`; Decline → `declineSession`.

## 5. `pages/SessionCallPage.tsx` — creator 1:1 (`/live/:roomId/session/:sessionId`)

Effect on load: `switchTo(sessionId, { video: session.type === 'video' })` — **the sessionId is
the broadcast target room**; the serialized chain tears down the public production and
reproduces tracks in the session router (only member besides the viewer).
Socket: `session:ended` → navigate back to `/live/:roomId` (or `/`);
`session:tick { sessionId, tokens, balance }` → live earnings + viewer balance banner
(gated on sessionId); `session:low-balance` warning. `endCall` → `studioApi.endSession`.

## 6. Show settings, bots and referrals (API)

Four new surfaces, all under `/studio/*` and all scoped to the signed-in creator.

- **`GET|PUT /studio/show-settings`** — the "My Show Settings" document: activities, offline
  status, previews, personal offers, show goal, X autopost, recording, who-can-chat, king of
  the room. Kept out of `updateProfile` so the two write paths stay disjoint. The public and
  private activity lists reuse `CreatorProfile.interestedIn` / `specifics`, which onboarding
  already fills, so a creator's answers carry forward.
- **`GET /studio/rates`** — returns the *full* rate card. The per-minute show rates
  (private / exclusive / spying / group / ticket) were already stored on `CreatorRates` and
  accepted by `updateRates`; only the read side was missing them.
- **`/studio/bots`** — `CreatorBot` + ordered `BotRule` rows. `audiencesFor()` and
  `renderWelcome()` are pure functions (unit-testable without a socket); `MAX_BOT_RULES` (6) and
  the message cap are enforced in the service, not just the UI. Rules are tried in order, so the
  first match wins.
- **`/studio/referral`** — `Referral` rows keyed on (referrer, referee). `attribute()` is
  idempotent so a re-submitted signup cannot inflate a funnel, and self-referral is ignored
  rather than rejected. The reward band is resolved from the referrer's referral count and
  paid exactly once, on the transition to `live`.

**Welcome bot.** `stream:join` runs `greetJoiner()` after the backlog, so the greeting is the
last line the viewer sees. It persists a message authored by the *creator* (so it reads like
something they wrote), is delivered to that socket as `chat:bot-message`, and skips `chatOnly`
joiners. Every failure is swallowed — a nicety must never break the join handshake.

## 7. Other studio pages

- `ConsolePage` (`/`): go-live card (`useGoLive`) over a gradient launchpad, live rooms list. It
  never calls `getUserMedia` — the creator's camera light only comes on from the pre-flight
  setup page (`PreFlightModal`, broadcast tab → "Set up broadcast") or the live room itself.
- `SessionsPage`, `SchedulePage`: rates, requests, scheduled calls (`callsApi.mine` etc.).
