# Phase 3 — Trust, Ops, Admin & Polish

> Scope of this document: detailed technical design for **Phase 3 only**. Builds on Phase 1 (core live) and Phase 2 (monetization/social). Completes the platform with safety, moderation, support, admin tooling, remaining discovery screens, and a full quality pass.

---

## 1. Goal & Exit Criteria

**Goal**: Safety, moderation, support, admin tooling, and full feature coverage + quality.

**Exit criteria (all must pass)**:
- [ ] Report flow: report → moderation queue → moderation action → notify, end-to-end.
- [ ] Block/unblock users; blocked users list; privacy & safety controls functional.
- [ ] Account security (2FA + password change), devices & sessions (logout other devices).
- [ ] Support: help center + ticket create/reply/track.
- [ ] Admin: users, creator verification, reports queue, live monitor (emergency stop), finance/payouts, packages, categories, tickets, audit logs, feature flags.
- [ ] All remaining discovery screens (Live Now, Recommended, Category, Trending, Filter/Sort) shipped.
- [ ] **All 42 viewer screens + studio + admin** implemented.
- [ ] Responsive verified (desktop/tablet/mobile), accessibility pass, no console errors.

## 2. Scope — What's IN / OUT

**IN Phase 3**
- Reports + moderation console + moderation actions
- Blocked users + privacy/safety settings
- Account security (2FA) + devices/sessions
- Help center + support tickets
- Remaining discovery screens + preferences
- Studio: moderation & word filters, onboarding/verification, schedule
- Admin: full tooling

**OUT Phase 3 (post-MVP / future)**
- Creator payout automation (manual payouts only in MVP)
- HLS fan-out for very large public rooms
- Recommendation ML (cold-start/heuristic only)
- Native mobile apps

## 3. Repo Structure (unchanged)

```
apps/web · apps/studio · apps/admin · apps/api · apps/media
packages/ui · packages/contracts · packages/config
```

## 4. Database Design (Phase 3 tables)

### 4.1 Reports / Moderation
| Table | Columns |
|-------|---------|
| `reports` | `reporterId`, `targetType` (`user`/`stream`/`message`), `targetId`, `reason`, `description`, `status` (`open`/`in_review`/`actioned`/`dismissed`), `moderatorId`, `resolution` |
| `moderation_actions` | `moderatorId`, `targetUserId`, `action` (`warn`/`mute`/`ban`/`block`/`suspend`), `durationSec?`, `reason`, `expiresAt` |

### 4.2 Support
| Table | Columns |
|-------|---------|
| `support_tickets` | `userId`, `category`, `subject`, `status` (`open`/`in_progress`/`resolved`/`closed`), `priority` |
| `support_messages` | `ticketId`, `senderType` (`user`/`support`), `message`, `attachmentUrl?` |
| `help_articles` | `title`, `slug`, `body`, `categoryId`, `active` |
| `help_categories` | `name`, `slug`, `sortOrder` |

### 4.3 Admin / Audit
| Table | Columns |
|-------|---------|
| `audit_logs` | `actorId`, `action`, `entityType`, `entityId`, `metaJson`, `ipHash` |
| `feature_flags` | `key`, `enabled`, `description`, `roles[]` |
| `payouts` | `creatorId`, `amountInr`, `status` (`pending`/`processing`/`paid`/`failed`), `reference`, `period` |
| `scheduled_streams` | `creatorId`, `title`, `scheduledAt`, `status` (`scheduled`/`cancelled`/`completed`) |

### 4.4 Changes to Phase 1/2 tables
- `users.twoFactorEnabled` + `twoFactorSecret` become active (2FA UI ships).
- `messages` gains `moderationReason` (already reserved).
- `blocks` UI becomes active (table exists since Phase 1).

### 4.5 Redis additions
- **Moderation bans**: `ban:user:{id}` TTL cache for fast enforcement.
- **Feature flag cache**: `flag:{key}`.

## 5. API Design (Phase 3 additions)

### 5.1 Reports / Block
```
POST   /reports                    GET   /users/me/blocked
POST   /users/:id/block            DELETE /users/:id/block
```

### 5.2 Account security / devices
```
POST   /auth/change-password       POST /auth/2fa/enable
POST   /auth/2fa/verify            POST /auth/2fa/disable
GET    /auth/sessions              DELETE /auth/sessions/:id
DELETE /auth/sessions              (logout all other devices)
```

### 5.3 Preferences / Privacy
```
GET  /users/me/preferences         PUT  /users/me/preferences
GET  /users/me/privacy             PUT  /users/me/privacy
```

### 5.4 Discovery (remaining)
```
GET /streams/live-now              GET /recommendations
GET /recommendations/creators      GET /trending
GET /categories/:id/streams        GET /search/filters
```

### 5.5 Help / Support
```
GET  /help/articles                GET  /help/categories
GET  /help/articles/:slug          GET  /support/tickets
POST /support/tickets              GET  /support/tickets/:id
POST /support/tickets/:id/messages
```

### 5.6 Studio (creator)
```
GET  /studio/schedule              POST /studio/schedule
PATCH /studio/schedule/:id         GET  /studio/moderation/filters
PUT  /studio/moderation/filters    POST /studio/creator/apply
GET  /studio/creator/status
```

### 5.7 Admin / Moderation
```
GET   /admin/users                 PATCH /admin/users/:id          (suspend/ban/role)
GET   /admin/reports               POST  /admin/reports/:id/action
GET   /admin/streams               POST  /admin/streams/:id/stop   (emergency stop)
GET   /admin/analytics             GET   /admin/transactions
GET   /admin/payouts               POST  /admin/payouts
POST  /admin/packages              PATCH /admin/packages/:id
POST  /admin/categories            PATCH /admin/categories/:id
GET   /admin/tickets               PATCH /admin/tickets/:id
GET   /admin/audit-logs            GET   /admin/flags
PUT   /admin/flags/:key            GET   /admin/verification
POST  /admin/verification/:id      (approve/reject creator)
```

### 5.8 WebSocket additions

| Dir | Event | Payload / purpose |
|-----|-------|-------------------|
| C→S | `moderation:action` | moderator action in live room |
| S→C | `moderation:notice` | warn/mute notice to target user |
| S→C | `stream:stopped` | admin emergency stop |

## 6. Key Flows

### 6.1 Report → moderation
1. User reports target (live room / profile / message) via shared `ReportDialog`.
2. `reports` row created (`open`), moderator/ops notified.
3. Moderator reviews queue → applies `moderation_actions` (warn/mute/ban/block/suspend).
4. Action cached in Redis, user notified, `reports.status=actioned`.

### 6.2 Creator verification
1. Creator applies (`/onboarding`).
2. Admin queue → approve/reject → `creator_profiles.verificationStatus` updated.
3. `Verified` badge reflects across Viewer/Studio.

### 6.3 Admin emergency stop
1. Admin live monitor → `POST /admin/streams/:id/stop`.
2. Room status `ended` → broadcast `stream:stopped` → viewers shown ended state.

## 7. Pages & Routes (Phase 3 additions)

### 7.1 Viewer (`apps/web`)
| Screen ID | Route |
|-----------|-------|
| AUTH-06 Account Security | `/security` |
| HOME-02 Live Now | `/live` |
| HOME-03 Recommended Creators | `/recommended` |
| DISC-03 Category Results | `/category/[id]` |
| DISC-04 Trending | `/trending` |
| DISC-05 Filter & Sort | `/search/filters` (bottom sheet) |
| PRO-03 Preferences | `/profile/preferences` |
| PRO-04 Privacy & Safety | `/profile/privacy` |
| PRO-05 Blocked Users | `/profile/blocked` |
| PRO-06 Devices & Sessions | `/profile/devices` |
| HELP-01 Help Center | `/help` |
| HELP-02 Report Dialog | shared component (no standalone route) |
| HELP-03 Support Ticket | `/support/tickets` |

### 7.2 Creator Studio (`apps/studio`)
| Screen | Route |
|--------|-------|
| Moderation & word filters | `/moderation` |
| Schedule | `/schedule` |
| Onboarding / verification | `/onboarding` |

### 7.3 Admin (`apps/admin`)
| Screen | Route |
|--------|-------|
| Dashboard / analytics | `/` |
| User management | `/users` · `/users/[id]` |
| Creator verification queue | `/verification` |
| Report / moderation queue | `/reports` |
| Live stream monitor | `/streams` |
| Finance / transactions / payouts | `/finance` |
| Token package management | `/packages` |
| Category management | `/categories` |
| Support / helpdesk | `/tickets` · `/tickets/[id]` |
| Audit logs | `/audit` |
| System settings / feature flags | `/settings` |

## 8. Design System scope (Phase 3 additions)

**Primitives**: `Toggle`, `Dropdown`, `Table` (desktop) / `StackedCard` (mobile), `FileInput`, `TagInput`.
**Composite**: `ReportDialog` (shared across live room/profile/messaging), `ModerationQueueRow`, `AuditLogRow`, `TicketThread`, `DeviceRow`, `FilterSheet`, `RankedCard` (trending top-10), `ScheduleCard`, `FlagToggle`, `SecurityCard`.

## 9. Build Order / Tasks (Phase 3)

1. **M3.1 — Reports & moderation**: report API + moderation console + actions + Redis ban cache.
2. **M3.2 — Safety**: block/unblock, privacy/safety settings, blocked users list.
3. **M3.3 — Security**: 2FA, change password, devices & sessions.
4. **M3.4 — Support**: help center + tickets + helpdesk.
5. **M3.5 — Discovery (remaining)**: Live Now, Recommended, Category, Trending, Filter/Sort.
6. **M3.6 — Preferences**: preferences + playback/autoplay controls.
7. **M3.7 — Studio**: moderation & word filters, onboarding/verification, schedule.
8. **M3.8 — Admin**: analytics, users, verification, reports, live monitor, finance/payouts, packages, categories, tickets, audit, feature flags.
9. **M3.9 — QA & polish**: accessibility pass, responsive verification, perf, no console errors.
10. **M3.10 — Handoff**: README, run instructions, component docs, known limitations.

## 10. Definition of Done (Phase 3 / Final)

- All 42 Viewer screens + Studio + Admin screens implemented with required states + 3 breakpoints.
- Report → moderation → action flow works end-to-end.
- Admin tooling covers users, finance, analytics, moderation, and settings.
- Accessibility basics verified (keyboard, focus, contrast, reduced-motion).
- No placeholder content, no console errors, no broken images/layout overflow.
- Build + lint + typecheck pass; full handoff documentation delivered.
