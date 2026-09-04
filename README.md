# Friend Live — Implementation Plan (3 Phases)

## Overview
Social live-streaming platform (friendship, conversation, gaming, music, learning). Full platform: **Viewer + Creator Studio + Admin/Moderation**, backed by a NestJS API and self-hosted mediasoup SFU.

**Stack**: React (Vite SPA) ×3 apps · NestJS (TypeScript) · mediasoup · PostgreSQL + Redis · Razorpay (INR → token ledger) · pnpm monorepo.

## Roles
| Role | App | Notes |
|------|-----|-------|
| Guest | web | Unauthenticated browse/preview |
| Viewer | web | `requirment.md` (42 screens) |
| Creator | studio | Go live, sessions, earnings, memberships |
| Moderator | admin | Report queue, live moderation |
| Support Agent | admin | Helpdesk tickets |
| Admin | admin | Users, finance, analytics, settings |

## Repo
```
apps/web · apps/studio · apps/admin · apps/api (NestJS) · apps/media (mediasoup)
packages/ui (design system) · packages/contracts (types + route map) · packages/config
```

---

## Phase 1 — Foundation & Core Live Experience
**Goal**: Prove the full vertical slice — a creator can go live and a viewer can watch with chat.

**Backend modules**: Auth (JWT+OTP) · Users · Categories · Streams/Rooms · Chat (WS) · Media signaling.
**Infra**: monorepo scaffold · Postgres/Redis · `packages/ui` tokens + primitives · `packages/contracts` (route map).

| Area | Screen IDs |
|------|-----------|
| Auth (Viewer) | AUTH-01 Sign Up · AUTH-02 Login · AUTH-03 OTP · AUTH-04 Forgot · AUTH-05 Reset |
| Discovery | HOME-01 Home Feed · DISC-01 Discover · DISC-02 Search · LIVE-01 Live Directory |
| Live | LIVE-02 Public Live Room (mediasoup + chat) |
| Social | CRE-01 Creator Profile · SOC-01 Following Feed |
| Profile | PRO-01 My Profile · PRO-02 Edit Profile |
| Studio | Go Live · Broadcaster Live Room · Dashboard |
| Admin | Login (basic role gate) |

**Exit criteria**: register/login/verify works · creator streams public room · viewer watches + chats · Home/Discover/Live/Creator/Profile render with loading/empty/error states.

---

## Phase 2 — Monetization & Social
**Goal**: Turn viewing into revenue — tokens, gifts, paid rooms, private sessions, memberships.

**Backend modules**: Wallet/Ledger · Payments (Razorpay) · Private Sessions (billing engine) · Memberships · Notifications · Gifts.

| Area | Screen IDs |
|------|-----------|
| Paid Live | LIVE-03 Paid Group Room · LIVE-06 Session End/Summary |
| Private | LIVE-04 Voice · LIVE-05 Video (per-minute billing) |
| Wallet | WAL-01 Overview · WAL-02 Buy Tokens · WAL-03 Confirmation · WAL-04 History · WAL-05 Result |
| Messaging | MSG-01 Inbox · MSG-02 Conversation |
| Memberships | MEM-01 Memberships · MEM-02 Detail |
| Social | SOC-02 Followers/Following · CRE-02 Past Lives |
| Notifications | NOT-01 Notifications |
| Studio | Rates · Session Requests · Earnings · Membership Plans |

**Exit criteria**: buy tokens (Razorpay) → server-credited balance → gift/join paid room/private call deduct correctly · idempotent, no double-charge · per-minute session billing works.

---

## Phase 3 — Trust, Ops, Admin & Polish
**Goal**: Safety, moderation, support, admin tooling, and full feature coverage + quality.

**Backend modules**: Reports/Moderation · Support · Admin (users/finance/analytics) · Audit · Feature flags.

| Area | Screen IDs |
|------|-----------|
| Discovery (remaining) | HOME-02 Live Now · HOME-03 Recommended · DISC-03 Category · DISC-04 Trending · DISC-05 Filter/Sort |
| Security | AUTH-06 Account Security · PRO-06 Devices/Sessions |
| Privacy | PRO-03 Preferences · PRO-04 Privacy/Safety · PRO-05 Blocked Users |
| Help | HELP-01 Help Center · HELP-02 Report Dialog · HELP-03 Support Ticket |
| Studio | Moderation & word filters · Onboarding/Verification · Schedule |
| Admin | Dashboard/Analytics · Users · Creator Verification · Reports Queue · Live Monitor · Finance/Payouts · Packages · Categories · Tickets · Audit · Settings |

**Exit criteria**: report → moderation queue → action · block/unblock · all 42 viewer screens + studio + admin done · responsive (desktop/tablet/mobile) · accessibility pass · no console errors · handoff docs.

---

## Global rules (apply to every phase)
- Every screen: **loading · empty · error · success · disabled · restricted** states + 3 breakpoints.
- Paid actions are confirmation-driven with server-confirmed balance.
- Reuse `packages/ui` components — no one-off cards/buttons.
- No hard-coded sample data in production routes; no raw API errors to client.

---

## Getting started (Phase 1)

**Prerequisites**: Node ≥ 20, pnpm 11, Docker.

```bash
pnpm install                 # install all workspace deps

docker compose up -d         # start Postgres + Redis + coturn (TURN)

cp apps/api/.env.example apps/api/.env
cp apps/media/.env.example apps/media/.env

pnpm db:generate             # generate Prisma client
pnpm db:migrate              # create + apply migrations
pnpm db:seed                 # seed categories + demo creators

# Terminal 1 — media (mediasoup SFU)
pnpm --filter @friend-live/media dev        # http://localhost:3002

# Terminal 2 — API (NestJS)
pnpm --filter @friend-live/api dev          # http://localhost:3001/api/v1

# Terminal 3 — viewer app
pnpm --filter @friend-live/web dev          # http://localhost:5173

# Terminal 4 — creator studio
pnpm --filter @friend-live/studio dev       # http://localhost:5174

# Terminal 5 — admin
pnpm --filter @friend-live/admin dev        # http://localhost:5175
```

**Seed credentials**

| Role | Identifier | Password |
|------|-----------|----------|
| Admin | `admin@friendlive.dev` | `admin12345` |
| Creator | `creator1@friendlive.dev` | `creator12345` |
| Creator | `creator2@friendlive.dev` | `creator12345` |
| Creator | `creator3@friendlive.dev` | `creator12345` |

**Notes**
- OTP is delivered to the API console by default (`OTP_PROVIDER=console`); swap in an email/SMS provider for production.
- The API gateway relays WebRTC signaling to the media service over HTTP (`MEDIA_SERVICE_URL`).
- Viewers must be logged in to watch a live room (unauthenticated sockets are rejected).
- WebRTC media: set `ANNOUNCED_IP` in `apps/media/.env` to your LAN IP (LAN testing) or public IP (internet), and set `TURN_URLS`/`TURN_USERNAME`/`TURN_CREDENTIAL` to your coturn server for NAT traversal. STUN/TURN ICE servers are advertised to clients automatically.
- `pnpm -r run typecheck` / `pnpm -r run lint` / `pnpm -r run build` validate the whole monorepo.

## Status

**Phase 1 — implemented.** A creator can go live (mediasoup WebRTC ingest), viewers can watch and chat (WebSocket + Socket.io), with auth (JWT + OTP), discovery, follow, profiles, studio, and a role-gated admin login.

**Phase 2 — implemented.** Tokens, Razorpay top-ups, gifts, paid group rooms, per-minute private sessions, memberships, DMs, notifications.

**Phase 3 — implemented.** Trust, ops, admin & polish:

- **Reports & moderation**: `POST /reports` from any profile/message/live room → admin/moderator queue (`/reports`) → warn/mute/suspend/ban with duration → Redis ban cache (`ban:user:{id}`) enforced at gateway + room access; target notified via `moderation:notice` + notification.
- **Safety**: block/unblock (`POST/DELETE /users/:id/block`, `/users/me/blocked`), privacy settings (DM policy, activity visibility), blocked-user enforcement in DMs and room chat.
- **Security**: change password, email-OTP two-factor auth (`2fa/enable` → `verify` → login challenge flow), device/session list with metadata parsed from user-agent, revoke single session or log out everywhere else.
- **Support**: seeded help center (`/help`) + ticket create/reply/track for viewers, helpdesk queue + status/priority controls for staff.
- **Discovery**: Live Now (`/live-now`), Recommended (`/recommended`), Category pages (`/category/:slug`), Trending top-10 (`/trending`, heuristic = viewers + last-hour joins/gifts), Filter & Sort sheet on Discover.
- **Preferences**: autoplay/quality/notification toggles persisted server-side.
- **Studio**: schedule streams ahead (auto-starts a public room at due time + notifies followers), word filters masked as `***` in your rooms' chat, verification apply/status UI.
- **Admin**: dashboard analytics, user management (suspend/ban/reinstate, all audited), creator verification queue, moderation queue, live monitor with emergency stop (broadcasts `stream:stopped`), finance (transactions + manual payouts with references), token packages, categories, helpdesk tickets, audit logs, feature flags (Redis-cached `flag:{key}`).

### Phase 3 notes
- 2FA codes are delivered by the same console OTP provider as registration (`OTP_PROVIDER=console`) — watch the API log during login when 2FA is enabled.
- Payouts are **manual**: staff create a payout, then mark it paid with a bank/UPI reference. No money movement is automated.
- Recommendations are heuristic (follows first, then popularity) — no ML.
- Every staff mutation writes an `audit_logs` row (actor, action, entity, IP hash).
- Seeded demo data: open reports, a support ticket, a pending payout, scheduled streams, feature flags, help articles — enough to exercise every admin screen immediately.

## Known limitations (post-MVP)
- Creator payout automation (manual payouts only)
- HLS fan-out for very large public rooms
- Recommendation ML (cold-start heuristics only)
- Native mobile apps

