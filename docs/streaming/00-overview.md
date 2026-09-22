# 00 — Streaming Architecture Overview

> "Friend Live" — a social live-streaming platform. This document set explains the **entire
> streaming stack in full depth**: how a session is created, how a creator goes live, how a
> viewer joins, how public / paid-group / private 1:1 modes work, how billing ticks, and how
> everything is torn down.

## Table of contents

| Doc | Contents |
|---|---|
| `00-overview.md` (this file) | Architecture diagram, infra map, security model, glossary |
| `01-sfu-media-service.md` | `apps/media` — the mediasoup SFU, every HTTP endpoint |
| `02-api-orchestrator.md` | `apps/api` — streaming services, socket gateway, billing, presence, recovery |
| `03-flows.md` | End-to-end sequence diagrams: go-live, join, purchase, 1:1 session, end |
| `04-client-web.md` | Viewer app hooks (`useLiveRoom`, `useCall`, …) |
| `05-client-studio.md` | Creator app — `BroadcastContext` broadcast engine |
| `06-data-and-events.md` | Prisma models, full event catalogs, Redis keys |

---

## 1. The four runtime pieces

```
                        ┌──────────────────────────────┐
   browsers             │        apps/api (NestJS)     │
  ┌──────────┐  WSS     │  REST :3001  socket.io ws    │
  │ apps/web │◄────────►│  PostgreSQL        Redis     │
  │ (viewer) │          └──────┬──────────────┬────────┘
  └──────────┘                 │ HTTP relay   │ EventEmitter2 bus (in-process)
  ┌──────────┐   WSS           ▼              │
  │ apps/    │◄────────►┌─────────────────┐    │
  │  studio  │          │ apps/media (SFU)│    │  fan-out to sockets
  │ (creator)│          │ mediasoup v3    │    │
  └──────────┘          │ port 3002       │    │
  ┌──────────┐          │ UDP 40000-49999 │    │
  │ apps/    │          └──────┬───────────┘    │
  │  admin   │                 │  RTP/SRTP      │
  └──────────┘                 ▼                │
                        plain UDP/WebRTC  ─────┘  (no, media never touches the API)
```

- **`apps/api`** — NestJS monolith. Owns everything *semantic*: rooms, sessions, access
  control, token billing, presence, chat, gifts, moderation, notifications. Runs the
  **Socket.IO gateway** (`EventsGateway`) that all three SPAs connect to. It is the **only
  caller of the SFU** — clients never talk to `apps/media` directly.
- **`apps/media`** — a bare-Node HTTP wrapper around **mediasoup v3** (an SFU — Selective
  Forwarding Unit). Holds routers, WebRTC transports, producers and consumers **in memory**.
  Stateless-ish by design: any room can be lazily re-created by asking for its router.
- **`apps/web` / `apps/studio` / `apps/admin`** — React (Vite) SPAs. `web` = viewer experience
  (browse, watch, chat, gift, book, 1:1 calls). `studio` = creator broadcast desk. `admin` =
  moderation (force-stop streams, analytics).
- **Infrastructure** (`docker-compose.yml`, `deploy/`): Postgres 16, Redis 7 (locks, presence
  TTL), **coturn** TURN server (NAT traversal), Caddy edge (TLS/HTTP3, proxies SPAs; nginx
  inside each SPA image proxies `/api/*` and `/socket.io/*` to the API).

## 2. / "Room" is the central abstraction

A **Room** (`Room` table) is *any* media context:

| `RoomType` | Meaning | Who can produce | Who can consume |
|---|---|---|---|
| `public` | Creator's main broadcast | creator only | everyone |
| `paid_group` | Pay-per-entry group show | creator only | purchasers (ledger `group_room`) |
| `private_group` | Scheduled/impromptu private group | creator (+booked join) | purchasers, seat-limited |
| `private_voice` / `private_video` | (legacy enum values; runtime uses `PrivateSession`) | creator **and** viewer | both participants |

Key idea: **a 1:1 session reuses the `Room`+`Room.status` machinery, but the mediasoup "room"
id is the `PrivateSession.id` itself** (`mediasoupRoomId = sessionId`). The socket gateway's
`canAccessRoom`/`canProduce` transparently resolves "roomId that is really a session id".

## 3. The mode machine (creator presence)

A creator can only be in **one** engagement at a time. `CreatorStatus` (stored DB-authoritative
in `CreatorProfile.presence`, cached in Redis under `presence:{userId}` with 90 s TTL):

```
offline ⇄ online ──[POST /streams]──► live                      (public broadcast)
live ──[start private group / accept 1:1]──► private_group | one_to_one
live ──[pause]──► paused (room.status) while presence stays live
private_* ──[session/group ends]──► live (exitToPublic) or online/offline (revertToBase)
```

`LiveModeService` (`apps/api/src/live-mode/live-mode.service.ts`) is the guard between public
and private:

- `enterPrivate(creatorId, mode, targetRoomId)` — guarded DB flip public room `live→paused`
  (guards prevent resurrecting an ended room), best-effort SFU `producers/pause`, then (last)
  presence flip. Idempotent.
- `exitToPublic(creatorId, fromMode)` — the exact mirror, plus `fanoutProducers` so viewers
  rebuild their pipelines, and `revertToBase` when no public room exists.

**The privacy invariant** is enforced at three layers:
1. `LiveModeService` pauses the public room's media (SFU `pause` on all producers).
2. The gateway's `rtc:consume` handler rejects consumers of a `public` room while the creator's
   status is `private_group` / `one_to_one` with the error string **`creator_busy`**
   (staff and the creator bypass).
3. `StreamsService.recoverPrivateLeaks()` (30 s reconciler) re-pauses anything that leaked.

## 4. Signaling & media path (the security model)

Clients do **not** hold tokens to the SFU. Sequence for every media interaction:

```
client ── socket ack (JWT-authed) ──► EventsGateway ── plain HTTP ──► SFU
client ◄──── ack {ok, data} ──────── EventsGateway ◄── JSON ──────── SFU
```

The SFU is only reachable on port 3002 and (in prod) only on the internal Docker network;
`MEDIA_SERVICE_URL=http://media:3002`. All ICEFOX/TURN credentials (`iceServers`) are handed to
clients as part of the `rtc:createTransport` response, built from `STUN_URLS`/`TURN_URLS` env of
the SFU — see `01-sfu-media-service.md`.

Codecs negotiated: **Opus** (audio), **VP8**, **VP9**, **H264** (video, `packetization-mode 1`).

## 5. Where state lives (and why restarts are safe)

| State | Where | Recovery strategy |
|---|---|---|
| Routers/transports/producers/consumers | SFU in-memory `Map<roomId, RoomState>` | Rooms are lazily re-created; dead rooms swept by reconcilers |
| Room/session/booking rows | Postgres (Prisma) | Source of truth |
| Creator presence | Postgres (authoritative) + Redis TTL 90 s cache | Heartbeat + 30 s sweep + heartbeat self-heal |
| Viewer count | Socket.IO `server.in('room:{id}').fetchSockets()` — **recomputed, never stored as a counter** | Recount on join/leave/disconnect; sole writer of `Room.currentParticipants` |
| Billing timers | API in-memory `Map<sessionId, {interval, tickCount}>` | Boot-time orphan sweep ends any `in_progress` session |
| Cross-instance mutual exclusion | Redis `SET NX EX` locks: `lock:reconcile`, `lock:group-activate:{id}`, `lock:call-book:{callId}`, `lock:calls-reconcile` | TTL guarantees release |
| Ban/mute | Redis (`ban:user:`, `mute:room:{roomId}:user:{userId}`) | TTL / admin removal |

Every periodic job (streams recovering, scheduled-group activation, calls orphan sweep,
presence sweep) is guarded by a Redis NX lock so multiple API replicas don't double-run them.
All money movement goes through `LedgerService` **double-entry** with unique idempotency keys
(`tick:{sessionId}:{n}`, `room_purchase:{roomId}:{userId}`, `gift:{key}`, `call:{id}:book:{user}:{seq}`).

## 6. Realtime transport

One **Socket.IO** connection per client (per app), authenticated at handshake with a JWT access
token (`client.handshake.auth.token`, `type === 'access'`), refreshed on every reconnect.
Socket rooms: `user:{id}`, `room:{id}`, `discovery`, `creator:{id}`. Every client→server event
uses the ack convention:

```ts
{ ok: true, data: ... } | { ok: false, error: string }
```

Internal fan-out is via **EventEmitter2** (`InternalEvent` names like `stream.started`,
`session.tick`) declared in `apps/api/src/common/events.ts` and consumed by `@OnEvent` methods
in `events.gateway.ts` — see `06-data-and-events.md` for the complete catalog.

## 7. Glossary

- **SFU** — Selective Forwarding Unit: server receives every participant's media and forwards
  it, without mixing; each subscriber picks codecs/qualities. This is what mediasoup is.
- **Router** — mediasoup's per-room codec capability domain (`routerRtpCapabilities`).
- **Transport** — a WebRTC ICE/DTLS session between one client and the SFU, direction
  `producer` (client→SFU) or `consumer` (SFU→client).
- **Producer** — a track (audio/video) published on a transport.
- **Consumer** — one participant's view of one producer.
- **Device** — `mediasoup-client`'s client-side peer of the Router.
- **Generation** (client concept) — the bundle of transports/consumers/tracks built during one
  "setup" run; torn down wholesale whenever the pipeline must be rebuilt.
- **Lead time** — `CreatorRates.scheduleLeadMinutes` (default 5, clamp 1–15): how long a
  scheduled private group waits before auto-activation.
- **Tick** — one 60 s billing debit of a private session.
