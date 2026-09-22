# 01 — `apps/media`: the mediasoup SFU

Source: `apps/media/src/index.ts` (single file, raw `node:http`, no framework).
Port: `PORT` (default **3002**). Invocable ops: SIGTERM closes worker + server.

## 1. Boot

`main()` runs at module load:

1. Creates one **mediasoup worker**: `createWorker({ logLevel: 'warn', rtcMinPort: RTC_MIN_PORT ?? 40000, rtcMaxPort: RTC_MAX_PORT ?? 49999 })`.
2. `rooms = new Map<string, RoomState>()` — **the entire SFU state**:
   ```ts
   interface RoomState {
     router: types.Router;
     transports: Map<string, types.WebRtcTransport>;
     producers:  Map<string, types.Producer>;
     consumers:  Map<string, types.Consumer>;
   }
   ```
3. Defines `roomState(roomId)` — lazily creates the RoomState **and the Router**
   (`worker.createRouter({ mediaCodecs })`) on first touch. Any `roomId` string is valid;
   the API passes either `Room.id` or `PrivateSession.id`.
4. Starts the HTTP server; SIGTERM → `worker.close(); server.close();`.
5. `uncaughtException` swallows `EPIPE`/`ECONNRESET`/`ERR_STREAM_PREMATURE_CLOSE`, else logs
   (`media service error:`) and `process.exit(1)`. Request/response error listeners do the same.
   `clientError` on ECONNRESET/EPIPE → `socket.destroy()`.

### Codecs
```ts
audio/opus  48000/2           prefPayload 127
video/VP8   90000             prefPayload 126
video/VP9   90000             prefPayload 125
video/H264  90000 packetization-mode: 1   prefPayload 124
```

### `resolveAnnouncedIp()`
Used as mediasoup `announcedIp` (what the server tells clients its IP is). Uses env
`ANNOUNCED_IP` if set and not a loopback value (`127.0.0.1`, `0.0.0.0`, `::1`); otherwise the
first non-internal IPv4 from `os.networkInterfaces()`; final fallback `127.0.0.1`.

### `buildIceServers()` → returned to clients on transport creation
- `STUN_URLS` (comma-split) → `{ urls: url }`
- `TURN_URLS` (comma-split) + `TURN_USERNAME`, `TURN_CREDENTIAL` (default `''`) →
  `{ urls, username, credential }`
- Dev defaults: `stun:stun.l.google.com:19302`, `turn:127.0.0.1:3478`, user `turn`,
  pass `turnsecret`. Prod (ansible): `turn:103.178.160.210:3478` (coturn host-networked,
  ports 3478 + relay 49160–49200).

## 2. HTTP surface

CORS on every response: `*` origin, `GET,POST,OPTIONS`, `OPTIONS → 204`.
Bodies via `readJson()` (empty body → `{}`). URL parsed as
`url.pathname.split('/').filter(Boolean)`. Unknown route → `404 { error: 'not found' }`;
thrown errors → `500 { error: message }`.

### `GET /health` → `{ ok: true }`

### `POST /rooms/:roomId/router`
`getRoom(roomId)` (creates router if new room) → `200 { routerRtpCapabilities }`.
**This is the only endpoint a room needs to come into existence** — one of the reasons the
whole stack survives restarts.

### `GET /rooms/:roomId/producers` → `{ producers: [{ producerId, kind }] }`
Empty list (not 404) when the room doesn't exist — used by late joiners and by the streams
reconciler (`recoverOfflineCreators()`) as a **liveness probe** (producer count `=== 0` ⇒ room
is dead).

### `POST /rooms/:roomId/producers/pause` | `/resume` → `{ ok, paused }`
Pauses/resumes **all producers in the room** (bulk privacy pause used by `LiveModeService`).
`404 { error: 'room not found' }` when unknown.

### `POST /rooms/:roomId/close`
`router.close()` + `rooms.delete(roomId)` → `{ ok: true }`. Idempotent no-op when missing.
Closing the router kills all its transports/producers/consumers.

### `POST /rooms/:roomId/transports`  (body `{ direction: 'producer' | 'consumer' }`)
```ts
transport = await router.createWebRtcTransport({
  listenIps: [{ ip: '0.0.0.0', announcedIp: ANNOUNCED_IP }],
  enableUdp: true, enableTcp: true, preferUdp: true,
});
```
Registered in `state.transports`; on `@close` it is auto-removed. Response is exactly what the
client needs to build a `mediasoup-client` Device transport + connect ICE:
`{ id, iceParameters, iceCandidates, dtlsParameters, iceServers }`.
`400 { error: 'direction must be producer or consumer' }`.

### `POST /rooms/:roomId/transports/:tid/connect` (body `{ dtlsParameters }`)
`transport.connect({ dtlsParameters })` → `{ ok: true }`. `404 'transport not found'`.

### `POST /rooms/:roomId/transports/:tid/producers` (body `{ kind, rtpParameters }`)
`transport.produce(...)`; stored in `state.producers` (removed on `@close`) →
`200 { producerId }`. `404 'transport not found'`.

### `POST /rooms/:roomId/transports/:tid/consumers` (body `{ producerId, rtpCapabilities }`)
1. (optional early) checks router can consume,
2. `transport.consume({ producerId, rtpCapabilities, paused: false })`, stored in
   `state.consumers` →
`200 { id, producerId, kind, rtpParameters }`.
Errors: `404 'transport not found'` / `404 'producer not found'` /
`400 'cannot consume this producer'`.

## 3. How the API uses it (`apps/api/src/media/media.service.ts`)

`MediaService` is the only HTTP client; thin fetch wrapper around the endpoints above,
base URL `config.get('MEDIA_SERVICE_URL') ?? 'http://localhost:3002'`:

| Method | SFU call |
|---|---|
| `createRouter(roomId)` | POST `/rooms/:id/router` → `{ routerRtpCapabilities }` |
| `closeRouter(roomId)` | POST `/rooms/:id/close` |
| `createTransport(roomId, direction)` | POST `/rooms/:id/transports` |
| `connectTransport(roomId, transportId, dtlsParameters)` | POST `.../connect` |
| `produce(roomId, transportId, kind, rtpParameters)` | POST `.../producers` → `{ producerId }` |
| `consume(roomId, transportId, producerId, rtpCapabilities)` | POST `.../consumers` → `{ id, … }` |
| `listProducers(roomId)` | GET `/rooms/:id/producers` → `[{ producerId, kind }]` |
| `setPaused(roomId, paused)` | POST `/rooms/:id/producers/pause|resume` |

Non-OK responses → `AppError { status: 502 BAD_GATEWAY, code: INTERNAL, detail: <SFU error string || 'Media service error.'> }.

## 4. Lifecycle & crash-safety notes

- Rooms exist in the SFU as soon as *anything* asks for their router; they disappear only via
  `close` (explicit teardown in `StreamsService.end`, `SessionsService.end`, reconcilers) or
  process death.
- Nothing is persisted: a crashed SFU mid-broadcast means clients' transports die; clients
  detect this as a `disconnect`/unmute-cycle and rebuild via their reconnect logic
  (`useLiveRoom` retries setup ×5; the API reconcilers re-close the stray Postgres status).
- Producer ids are stable within a room lifetime; clients track them via the
  `rtc:newProducer` socket event + join-time replay, not by persistence.
