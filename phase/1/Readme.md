# Phase 1 — Foundation & Core Live Experience

> Scope of this document: detailed technical design for **Phase 1 only**. It defines the DB schema, REST/WebSocket API, mediasoup signaling, pages/routes, and build order needed to prove the vertical slice: *a creator can go live and a viewer can watch with chat*.

---

## 1. Goal & Exit Criteria

**Goal**: Prove the full vertical slice — a creator can go live and a viewer can watch with chat.

**Exit criteria (all must pass before moving to Phase 2)**:
- [ ] Viewer can register, log in, verify email/phone (OTP), reset password.
- [ ] Creator can start a public live room (mediasoup WebRTC ingest).
- [ ] Viewer can join the room, receive video/audio, and send/receive chat.
- [ ] Home, Discover, Search, Live Directory, Creator Profile, Following, My Profile, Edit Profile render with **loading / empty / error** states.
- [ ] Live room supports **connecting / live / reconnecting / ended** states.
- [ ] Role gate: `viewer`, `creator`, `admin` all authenticate to their respective app.
- [ ] No hard-coded sample data in production routes; no raw API errors surfaced to client.

## 2. Scope — What's IN / OUT

**IN Phase 1**
- Auth (register / login / OTP / forgot / reset) — Viewer + Creator + Admin
- Public live rooms only (mediasoup) + live chat (WS)
- Discovery: categories, search (creators + live), live directory
- Social: follow/unfollow, following feed, creator profile
- Viewer profile + edit profile
- Studio: go-live setup, broadcaster live room (with basic moderation)
- Admin: authenticated login + role gate only

**OUT Phase 1 (deferred)**
- Tokens, wallet, payments, gifts (→ Phase 2)
- Paid group rooms, private voice/video sessions, memberships (→ Phase 2)
- Notifications, private DMs inbox (→ Phase 2)
- Reports/moderation console, blocked users, support, devices (→ Phase 3)
- Replays/trending/recommendations/filter-sort (→ Phase 3)

## 3. Repo Structure (Phase 1)

```
friend-live/
  apps/
    web/          Viewer SPA (React + Vite + TS)
    studio/       Creator Studio SPA (React + Vite + TS)
    admin/        Admin/Mod SPA (React + Vite + TS)
    api/          NestJS backend (REST + WS gateway)
    media/        mediasoup SFU worker service (Node.js)
  packages/
    ui/           Design tokens + shared component library
    contracts/    Shared TS types + API schemas + route/screen map
    config/       ESLint, TS, Vite configs
  phase/
    1/Readme.md   this file
```

## 4. Database Design (Phase 1 tables)

Conventions: UUID primary keys, `camelCase` columns, `createdAt`/`updatedAt` on all tables, `snake_case` table names via `@@map`. Balance/tokens are **not** in Phase 1.

### 4.1 Identity & Auth
| Table | Columns |
|-------|---------|
| `users` | `email`, `phone`, `passwordHash`, `role` (`viewer`/`creator`/`moderator`/`support`/`admin`), `status` (`active`/`restricted`/`suspended`/`banned`), `emailVerified`, `phoneVerified`, `twoFactorEnabled`, `lastLoginAt` |
| `user_sessions` | `userId`, `deviceType`, `os`, `browser`, `ipHash`, `lastActiveAt`, `isCurrent`, `refreshTokenHash` |
| `otp_codes` | `userId`, `purpose` (`register`/`login`/`reset`), `hash`, `attempts`, `expiresAt` |
| `password_resets` | `userId`, `tokenHash`, `usedAt`, `expiresAt` |

### 4.2 Creator
| Table | Columns |
|-------|---------|
| `creator_profiles` | `userId` (unique FK), `displayName`, `handle` (unique), `bio`, `avatarUrl`, `bannerUrl`, `categories[]`, `languages[]`, `verificationStatus` (`unverified`/`pending`/`verified`/`rejected`) |
| `creator_rates` | `creatorId` (FK), `voiceRatePerMinTokens`, `videoRatePerMinTokens`, `groupRoomPriceTokens`, `giftsEnabled` — *populated later; scaffolded in Phase 1* |

### 4.3 Social graph
| Table | Columns |
|-------|---------|
| `follows` | `followerId`, `creatorId` (composite unique) |
| `blocks` | `blockerId`, `blockedId`, `reason` (composite unique) — *scaffolded, UI in Phase 3* |

### 4.4 Categories / Discovery
| Table | Columns |
|-------|---------|
| `categories` | `name`, `slug`, `icon`, `accentColor`, `sortOrder`, `active` |

### 4.5 Streams / Rooms
| Table | Columns |
|-------|---------|
| `rooms` | `creatorId`, `type` (`public` only in Phase 1; enum reserves `paid_group`/`private_voice`/`private_video`), `title`, `description`, `categoryId`, `language`, `status` (`scheduled`/`live`/`ended`/`cancelled`), `priceTokens`, `participantLimit`, `currentParticipants`, `startedAt`, `endedAt`, `mediasoupRoomId` |
| `room_participants` | `roomId`, `userId`, `role` (`viewer`/`creator`/`moderator`), `joinedAt`, `leftAt`, `muted` |

### 4.6 Chat
| Table | Columns |
|-------|---------|
| `conversations` | `type` (`direct`/`room`), `roomId?`, `lastMessageAt` — *direct DMs UI in Phase 2* |
| `conversation_members` | `conversationId`, `userId`, `lastReadAt` |
| `messages` | `conversationId`, `senderId`, `kind` (`text`/`emoji`/`system`), `content`, `status` (`sent`/`moderated`/`failed`), `moderatedReason?`, `createdAt` |
| `pinned_messages` | `roomId`, `messageId`, `pinnedBy`, `expiresAt?` |

### 4.7 Relations (Phase 1)
```
users 1─1 creator_profiles · users 1─1 creator_rates
users 1─∞ follows(follower) · users 1─∞ rooms(creator)
rooms 1─∞ room_participants · rooms 1─∞ conversations(type=room) 1─∞ messages
users 1─∞ user_sessions · users 1─∞ otp_codes
```

### 4.8 Redis responsibilities (Phase 1)
- **Presence**: `presence:user:{id}` → online/offline + current room (TTL).
- **Live counters**: `room:{id}:viewers` (incr/decr on join/leave).
- **Rate limiting**: login, OTP, chat send.
- **Pub/Sub**: chat fan-out across API replicas.

## 5. API Design (Phase 1)

Conventions: base `/api/v1`, JSON, JWT `Bearer` in `Authorization`, refresh via httpOnly cookie. Cursor pagination (`?cursor=&limit=`). Errors: RFC-7807 `{ type, title, status, code, detail }` — never raw errors.

### 5.1 Auth
```
POST   /auth/register            POST /auth/verify-otp
POST   /auth/login               POST /auth/resend-otp
POST   /auth/refresh             POST /auth/logout
POST   /auth/forgot-password     POST /auth/reset-password
GET    /auth/sessions            DELETE /auth/sessions/:id
DELETE /auth/sessions            (logout all other devices)
```

### 5.2 Users / Profile
```
GET    /users/me                 PATCH /users/me
POST   /users/me/avatar          GET   /users/:id          (public profile)
GET    /users/:id/followers      GET   /users/:id/following
POST   /users/:id/follow         DELETE /users/:id/follow
```

### 5.3 Categories / Discovery / Search
```
GET /categories                  GET /discover
GET /search?q=&type=creators|live|categories
```

### 5.4 Streams / Live Rooms
```
GET    /streams/live             GET   /streams/:id
POST   /streams                  (creator: go live)
PATCH  /streams/:id              DELETE /streams/:id       (end stream)
POST   /streams/:id/join         POST  /streams/:id/leave
GET    /streams/:id/participants
GET    /streams/:id/media        (mediasoup router/transport tokens)
```

### 5.5 Chat
```
GET  /conversations/:id/messages?cursor=    (room chat backlog)
POST /conversations/:id/messages
```

### 5.6 Studio (creator)
```
GET  /studio/overview            GET  /studio/streams
POST /studio/creator/apply       (verification request)
PUT  /studio/profile             (bio/categories/languages)
```

### 5.7 Admin (Phase 1)
```
GET /admin/me                    (role gate check)
```

### 5.8 WebSocket events (Socket.io gateway)

| Dir | Event | Payload / purpose |
|-----|-------|-------------------|
| C→S | `stream:join` | `{ roomId }` → subscribe, get viewers + chat backlog |
| C→S | `stream:leave` | leave room |
| C→S | `chat:send` | `{ roomId, content, kind }` |
| C→S | `chat:typing` | typing indicator |
| C→S | `rtc:getRouterRtpCapabilities` | mediasoup handshake |
| C→S | `rtc:createTransport` | producer (creator) / consumer (viewer) |
| C→S | `rtc:connectTransport` / `rtc:produce` / `rtc:consume` | WebRTC signaling |
| S→C | `stream:started` / `stream:ended` | live status change |
| S→C | `stream:viewer-count` | `{ roomId, count }` |
| S→C | `chat:message` | new message |
| S→C | `chat:moderated` | message removed/replaced |
| S→C | `presence:update` | creator online/offline |
| S→C | `rtc:newProducer` / `rtc:consumerClosed` | SFU fan-out |

### 5.9 mediasoup signaling flow
1. Creator (`studio`) calls `POST /streams` → API creates room (status `live`).
2. Creator opens socket, `rtc:createTransport(producer)` → gateway asks `media` service for a producer `WebRtcTransport` (ICE/DTLS params).
3. Creator `connectTransport` → `produce()` audio+video tracks to the SFU router.
4. Viewer calls `POST /streams/:id/join`, then `rtc:createTransport(consumer)`.
5. Gateway consumes the creator's producer into the viewer's consumer transport.
6. On end: creator `DELETE /streams/:id` → room status `ended` → broadcast `stream:ended`.

## 6. Pages & Routes (Phase 1)

### 6.1 Viewer (`apps/web`)
| Screen ID | Route |
|-----------|-------|
| AUTH-01 Sign Up | `/signup` |
| AUTH-02 Login | `/login` |
| AUTH-03 OTP / Verify | `/verify` |
| AUTH-04 Forgot Password | `/forgot-password` |
| AUTH-05 Reset Password | `/reset-password` |
| HOME-01 Home Feed | `/` |
| DISC-01 Discover | `/discover` |
| DISC-02 Search Results | `/search` |
| LIVE-01 Live Directory | `/live-directory` |
| LIVE-02 Public Live Room | `/live/[roomId]` |
| CRE-01 Creator Profile | `/creator/[handle]` |
| SOC-01 Following Feed | `/following` |
| PRO-01 My Profile | `/profile` |
| PRO-02 Edit Profile | `/profile/edit` |

### 6.2 Creator Studio (`apps/studio`)
| Screen | Route |
|--------|-------|
| Dashboard / overview | `/` |
| Go Live (pre-stream setup) | `/go-live` |
| Broadcaster live room | `/live/[roomId]` |
| Stream manager | `/streams` |
| Creator profile settings | `/settings/profile` |
| Onboarding / verification | `/onboarding` |

### 6.3 Admin (`apps/admin`)
| Screen | Route |
|--------|-------|
| Login + role gate | `/login` |
| Placeholder dashboard (role-gated) | `/` |

### 6.4 Route → Screen ID map (source of truth in `packages/contracts/pages.ts`)
```
/                       → HOME-01
/signup                 → AUTH-01
/login                  → AUTH-02
/verify                 → AUTH-03
/forgot-password        → AUTH-04
/reset-password         → AUTH-05
/discover               → DISC-01
/search                 → DISC-02
/live-directory         → LIVE-01
/live/[roomId]          → LIVE-02
/creator/[handle]       → CRE-01
/following              → SOC-01
/profile                → PRO-01
/profile/edit           → PRO-02
```

## 7. Design System scope (`packages/ui`)

**Tokens**: `color.*`, `space.*`, `typography.*`, `radius.*`, `shadow.*`, `motion.*` (respect `prefers-reduced-motion`).

**Primitives (build in Phase 1)**: `Button` (hover/active/disabled/loading), `Input` (+ validation), `Avatar` (online/live/verified), `Badge` (Live/Verified), `Modal`, `Toast`, `Skeleton`, `EmptyState`, `Tabs`, `Card`, `Spinner`.

**Composite (Phase 1)**: `CreatorCard` (live/offline/verified/following), `StreamCard` (live/offline/compact), `LiveRoomShell` (public/connecting/reconnecting/ended), `ChatMessage` (own/other/system/moderation), `FollowButton` (optimistic + rollback).

## 8. Build Order / Tasks (Phase 1)

1. **M1.0 — Scaffold**: pnpm monorepo, `packages/config`, `packages/contracts`, `packages/ui` tokens, docker-compose (Postgres + Redis), CI (lint/typecheck).
2. **M1.1 — DB & Prisma**: schema per §4, migrations, seed (categories + demo creators).
3. **M1.2 — Auth**: register/login/OTP/forgot/reset + JWT + refresh + sessions.
4. **M1.3 — API core**: users, categories, streams, follow, chat endpoints.
5. **M1.4 — WebSocket gateway**: chat + presence + viewer counters.
6. **M1.5 — Media service**: mediasoup worker, producer/consumer transports, signaling.
7. **M1.6 — Viewer app**: auth screens → Home → Discover → Search → Live Directory → Live Room → Creator Profile → Following → Profile/Edit.
8. **M1.7 — Studio app**: onboarding → dashboard → go-live → broadcaster room.
9. **M1.8 — Admin app**: login + role gate.
10. **M1.9 — QA**: exit-criteria checklist, responsive + state pass, no console errors.

## 9. Definition of Done (Phase 1)

- Every Phase 1 screen ships with **loading / empty / error / success / disabled / restricted** states and **desktop + tablet + mobile** layouts.
- Live room supports connecting / live / reconnecting / ended states.
- Chat supports send / fail / moderation states.
- No raw API errors to client; no hard-coded sample data in production routes.
- Build + lint + typecheck pass; README updated with run instructions and known limitations.
