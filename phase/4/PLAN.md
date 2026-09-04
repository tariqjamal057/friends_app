# Phase 4 — Live Feature Hardening Plan (Modes & Seamless State)

> Scope: make the three live modes — **public**, **private group**, **1:1 session** — switch
> reliably and update state seamlessly. Builds on Phases 1–3. Approved direction:
> fix backend transition bugs + unify frontend state together; in-place pragmatic switching
> (keep routing, preserve connection/chat across routes).

## Problem summary (audit findings)

### Critical transition bugs
| # | Issue | Location |
|---|-------|----------|
| B1a | `endActiveChildGroups` misses `scheduled` children → orphaned groups activate after parent ended | `streams.service.ts` |
| B1b | `activateGroup` pauses the parent without checking it is still live → resurrects ended rooms as `paused` | `streams.service.ts` |
| B1c | Due-group activation has no lock → double activation with multiple API instances | `streams.service.ts` |
| B2 | Mode transitions are non-atomic (media → DB → presence, no transaction, no idempotency) | `streams.service.ts`, `sessions.service.ts` |
| B3 | No reconciliation: creator crash leaves public room stuck `paused` forever | presence/streams |

### Frontend state fragmentation
| # | Issue | Location |
|---|-------|----------|
| A1 | 2–3 socket connections per viewer (`useCall`, `useLiveRoom`, `useSocket`); token frozen at connect → reconnect loop after refresh | web/studio libs |
| A2 | Viewer mode state = 4 loose useStates reconciled ad-hoc; duplicate signaling (`creator:mode` vs `creator:in-call/call-ended`) | `useLiveRoom.ts`, `events.gateway.ts` |
| A3 | Join replay is piecemeal (backlog, producers, paused?, mode?) — races with live changes | `events.gateway.ts` |
| C1 | Switching modes = full remount: new socket/device, chat + viewer count reset | pages |
| C2 | Mode chips decorative; "Request private" fires while creator busy → guaranteed server error | `LiveRoomPage.tsx` |
| C3 | Studio `switchTo`: sets room id before async work, no rollback, concurrent clicks silently dropped | `BroadcastContext.tsx` |
| D | Two viewer-count systems (Redis incr/decr vs socket recount) write the same column | streams/gateway |

## Fixes

### B1 — Transition bug fixes (`apps/api/src/streams/streams.service.ts`)
- End child groups with status `live | paused | scheduled`; emit cancel for scheduled ones.
- `activateGroup`: re-read parent; only pause/resume when parent is `live | paused`;
  otherwise cancel the group and notify.
- Redis `SET NX EX` lock per group id around activation.

### B2 — Transactional mode engine (new `apps/api/src/live-mode/live-mode.service.ts`)
Single home for the four transitions, each idempotent and crash-safe:
- `enterGroup(creatorId, groupId)` / `exitGroupToPublic(creatorId, groupId)`
- `enterSession(creatorId, sessionId)` / `exitSessionToPublic(creatorId)`
- DB writes inside `prisma.$transaction`; media pause/resume best-effort with compensation;
  `presence.setStatus` emitted last (single fan-out point).
`streams.service.ts` + `sessions.service.ts` delegate to it (pause/resume helpers removed).

### B3 — Reconciliation sweep (`presence` + `streams` schedulers)
Every sweep tick:
- public rooms stuck `paused` while creator presence is `live` → resume them;
- public/group rooms active while creator presence is `offline` past grace → end room +
  all children (reuse fixed `endActiveChildGroups`) and go offline cleanly.

### A1 — Shared socket manager (new `apps/web/src/lib/liveSocket.ts`, mirrored in studio)
- One singleton per app; `auth` middleware reads the **current** access token on every
  connect/reconnect attempt.
- `joinRoom(roomId)` resolves on server ack; `leaveRoom(roomId)` acks before disconnect,
  so unmounts never lose the leave event.

### A2 — Unified live session state (new `apps/web/src/lib/liveSession.ts`)
```
{ mode: 'public' | 'private_group' | 'one_to_one',
  phase: ConnectionState, mediaRoomId, creatorMode: CreatorStatus,
  viewerCount, messages[] }
```
- One reducer consumes every event; `creator:in-call` / `creator:call-ended` collapse into
  `creator:mode` semantics. `useLiveRoom` becomes a thin binding over this store.

### A3 — Atomic join snapshot (`events.gateway.ts`)
`stream:join` ack now returns `{ roomStatus, creatorStatus, viewerCount }`; clients hydrate
from the snapshot once instead of racing piecemeal events. Producer replay dedupes by id.

### C — Seamless switching
- Chat cache keyed by roomId survives route changes (module-level LRU-ish map);
  backlog uses a `sinceId` cursor so reconnects don't duplicate messages.
- Mode chips render from unified state: Group chip opens invite/price flow, 1:1 chip opens
  rate confirm; disabled = server truth. Creator-busy pre-check before requesting private.
- Studio `BroadcastContext.switchTo`: queue concurrent switches via promise chain, roll back
  `activeRoomIdRef` on failure, surface error state instead of silent drop.

### D — Single source of truth for viewer count
Gateway socket recount stays canonical (accurate across refreshes). Redis incr/decr counters
and their writes to `currentParticipants` are removed from join/leave paths.

## Build order

1. B1 stream bug fixes
2. B2 LiveModeService + delegation
3. B3 reconciliation sweep
4. A1 shared socket manager (web + studio)
5. A3 atomic snapshot (gateway first, then clients)
6. A2 unified store + useLiveRoom rewrite
7. C1 chat cache + cursor, C2 chips/pre-check, C3 studio hardening
8. D viewer-count unification
9. Verify: `pnpm lint && pnpm typecheck && pnpm build`

## Verification matrix (manual)

- public → start group → viewers see overlay, group viewers watch → end group → public resumes
- public → accept 1:1 → both sides in call → end → public resumes, overlay clears
- parent ends while a group is still `scheduled` → group cancelled, parent not resurrected
- creator kills tab mid-group → sweep recovers within ~1–2 min, room ends cleanly
- viewer navigates room → session → back: chat history intact, no duplicate backlog

---

## Implementation status (completed)

All fixes landed; `pnpm lint`, `pnpm typecheck`, `pnpm build` green across the workspace.

**Backend**
- `streams.service.ts` — scheduled children now cancelled with parent (`endActiveChildGroups`),
  due-group activation takes a Redis `SET NX` lock, `activateGroup` cancels when the parent
  is gone/ended instead of resurrecting it.
- `live-mode/live-mode.service.ts` (new) — `enterPrivate` / `exitToPublic`: status-guarded
  atomic updates, best-effort media ops, presence flips last. Delegated from
  `streams.service.ts` and `sessions.service.ts`; duplicated pause/resume helpers removed.
  Note: `exitToPublic` deliberately has **no presence gate** — after a crash presence may
  already read `offline`, and recovery must still resume the public stream; idempotency is
  guaranteed by guarded updates instead.
- Reconciliation sweep in `streams.service.ts` (`recoverRooms`, NX-locked, 30s):
  - paused public room + presence `live` → auto-resume + re-fan-out;
  - live/paused root rooms whose creator is offline and producing nothing → clean teardown
    incl. child groups; paused roots with a live child are left alone unless that child is
    dead too.
- `sessions.service.ts` — orphaned-session finalizer at boot also resumes parents via
  `exitToPublic`.
- Gateway — `stream:join` acks an atomic snapshot `{ roomStatus, creatorStatus, viewerCount }`;
  piecemeal `stream:paused`/`creator:mode` replay emits removed. Viewer counting is now
  single-source (`recountViewers`); REST join/leave Redis counters removed.

**Frontend (web)**
- `lib/liveSocket.ts` (new) — one socket per app, auth resolved on every connect/reconnect,
  acked `joinLiveRoom(roomId, since?)` / `leaveLiveRoom()` with timeouts.
- `lib/liveSession.ts` (new) — reducer store (`phase`, `creatorMode`, `viewerCount`,
  `messages`) with sticky-ended phases, id-deduped backlog merge, message cap, and a
  cross-route chat cache. `useLiveRoom` rewritten on top of it (snapshot hydration,
  per-generation transport teardown, producer buffering during handshake).
- `useCall`, `useLivePreview`, `useSocket` migrated onto the shared socket;
  previews no longer `disconnect()` it. Fresh mediasoup `Device` per reconnect attempt
  (double-`load()` guard).
- `LiveRoomPage` — mode chips functional: Group opens a rooms modal (live + countdown rows),
  Private 1:1 requests directly with price label, disabled states reflect server truth,
  creator-busy pre-check before requesting.

**Frontend (studio)**
- `BroadcastContext` rewritten: single socket with mount-once listeners gated by
  `activeRoomIdRef`; `start`/`switchTo` unified into a queued switch chain that builds the
  new pipeline before retiring the old one (real rollback), exposes `switching`;
  BroadcasterRoomPage/GroupBroadcastPage show non-fatal error banners + "Switching…" badge.

**Deferred (out of scope for this phase)**
- Billing first-minute drift (tick interval starts at accept; partial minutes unbilled) and
  multi-instance billing durability.
- Code-splitting for >500 kB bundles (build warning, pre-existing).
