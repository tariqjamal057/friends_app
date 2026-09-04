# Phase 2 — Monetization & Social

> Scope of this document: detailed technical design for **Phase 2 only**. Builds on Phase 1 (auth, public live rooms, chat, discovery). Introduces the token economy, Razorpay payments, gifts, paid group rooms, private voice/video sessions with per-minute billing, memberships, DMs, and notifications.

---

## 1. Goal & Exit Criteria

**Goal**: Turn viewing into revenue — tokens, gifts, paid rooms, private sessions, memberships.

**Exit criteria (all must pass before moving to Phase 3)**:
- [ ] Viewer buys a token package via Razorpay; balance is credited **server-side only**.
- [ ] Gift / paid-group-room / private-session debits are idempotent — no double-charge on retry.
- [ ] Paid group room: preview → confirmation → deduct → join → session end works.
- [ ] Private voice/video session: request → accept → connect (mediasoup) → per-minute billing → end/summary works with low-balance warning.
- [ ] Memberships: join / detail / cancel with renewal status visible.
- [ ] DMs: inbox + conversation with send / fail / moderation states.
- [ ] Notifications: activity / live / transaction / system alerts with deep-links.
- [ ] Wallet screens (Overview / Buy / Confirm / History / Result) render all required states.

## 2. Scope — What's IN / OUT

**IN Phase 2**
- Token ledger + wallet (server-authoritative balance)
- Razorpay integration (orders + webhook signature verification)
- Gifts/tips in live rooms
- Paid group rooms
- Private voice + video sessions with per-minute billing
- Memberships (plans + active memberships)
- Direct messages inbox + conversation
- Notifications
- Studio: rates, session requests, earnings, membership plans

**OUT Phase 2 (deferred to Phase 3)**
- Reports / moderation console / blocked users
- Support tickets, help center
- Account security (2FA), devices & sessions
- Trending, recommendations, category results, filter/sort
- Admin analytics / finance / payouts
- Replays / past-lives UI (CRE-02 is included below as data + card, refined in Phase 3)

## 3. Repo Structure (unchanged from Phase 1)

```
apps/web · apps/studio · apps/admin · apps/api · apps/media
packages/ui · packages/contracts · packages/config
```

## 4. Database Design (Phase 2 tables)

All balances are **derived from the ledger**, never stored as a single mutable number.

### 4.1 Wallet / Payments
| Table | Columns |
|-------|---------|
| `token_ledger` | `userId`, `direction` (`credit`/`debit`), `amountTokens`, `reason` (`purchase`/`gift`/`group_room`/`private_session`/`membership`/`refund`/`bonus`/`promo`), `refType`, `refId`, `balanceAfter`, **`idempotencyKey` (unique)** |
| `token_packages` | `name`, `tokens`, `bonusTokens`, `priceInr`, `currency`, `active`, `popular`, `sortOrder` |
| `payment_orders` | `userId`, `packageId`, `razorpayOrderId`, `razorpayPaymentId?`, `amountInr`, `tokens`, `bonusTokens`, `status` (`created`/`paid`/`failed`/`refunded`), `paidAt` |
| `gift_catalog` | `name`, `iconUrl`, `tokenPrice` |
| `gifts` | `roomId`, `senderId`, `recipientId`, `giftId`, `amountTokens` |

### 4.2 Private sessions (billing engine)
| Table | Columns |
|-------|---------|
| `private_sessions` | `creatorId`, `viewerId`, `type` (`voice`/`video`), `status` (`requested`/`accepted`/`in_progress`/`ended`/`declined`/`cancelled`), `ratePerMinTokens`, `startedAt`, `endedAt`, `durationSec`, `totalTokens`, `mediasoupRoomId` |
| `session_billing_ticks` | `sessionId`, `tickAt`, `tokens` |

### 4.3 Memberships
| Table | Columns |
|-------|---------|
| `membership_plans` | `creatorId`, `name`, `priceTokens`, `period` (`monthly`/`one_time`), `benefitsJson`, `active` |
| `memberships` | `userId`, `planId`, `status` (`active`/`expired`/`cancelled`), `startedAt`, `renewsAt`, `cancelledAt` |

### 4.4 Notifications
| Table | Columns |
|-------|---------|
| `notifications` | `userId`, `type` (`activity`/`live`/`transaction`/`system`/`action_required`), `title`, `body`, `dataJson` (deep-link payload), `readAt` |

### 4.5 Changes to Phase 1 tables
- `rooms.type` now includes `paid_group`, `private_voice`, `private_video` (enum was reserved in Phase 1).
- `conversations.type = direct` becomes active (DM UI ships now).
- `messages.kind` gains `gift`; `messages.status` gains `delivered`/`read`.

### 4.6 Redis additions
- **Idempotency cache**: gift/order/join double-submit guard (`idem:{key}` TTL).
- **Billing ticks**: session heartbeat keys (`session:{id}:tick`).
- **Notification fan-out** via pub/sub.

## 5. API Design (Phase 2 additions)

### 5.1 Wallet / Payments
```
GET  /wallet                      (balance + recent ledger)
GET  /wallet/packages             POST /wallet/orders        (create Razorpay order)
POST /wallet/orders/:id/confirm   (verify signature → credit ledger)
GET  /wallet/transactions         GET  /wallet/transactions/:id
```

### 5.2 Gifts
```
GET  /gifts/catalog               POST /streams/:id/gift     (idempotent debit + broadcast)
```

### 5.3 Paid group rooms
```
POST /streams/:id/purchase        (confirm price → debit → join)
```

### 5.4 Private sessions
```
POST   /sessions                  (request voice/video)
GET    /sessions/:id              POST /sessions/:id/accept   (creator)
POST   /sessions/:id/decline      POST /sessions/:id/end      (finalize billing)
GET    /sessions                  (history)
POST   /sessions/:id/reconnect
```

### 5.5 Memberships
```
GET  /memberships                 GET  /memberships/:id
POST /memberships                 (join plan → debit)
POST /memberships/:id/cancel      GET  /creators/:id/plans
```

### 5.6 Messages (DMs)
```
GET    /conversations             POST /conversations          (open DM with creator)
GET    /conversations/:id/messages?cursor=
POST   /conversations/:id/messages
PATCH  /conversations/:id/read    POST /conversations/:id/block
DELETE /conversations/:id         (archive)
```

### 5.7 Notifications
```
GET /notifications                PATCH /notifications/:id/read
POST /notifications/read-all
```

### 5.8 Studio (creator)
```
GET  /studio/earnings             GET  /studio/session-requests
PUT  /studio/rates                GET  /studio/plans
POST /studio/plans                PATCH /studio/plans/:id
```

### 5.9 WebSocket additions

| Dir | Event | Payload / purpose |
|-----|-------|-------------------|
| C→S | `gift:send` | `{ roomId, giftId }` → ledger debit → broadcast |
| C→S | `session:request` | `{ creatorId, type }` |
| C→S | `session:accept` / `session:decline` / `session:end` | lifecycle |
| S→C | `gift:received` | `{ gift, sender, amount }` |
| S→C | `wallet:balance` | updated balance after debit |
| S→C | `session:incoming` / `session:accepted` / `session:declined` | private session events |
| S→C | `notification:new` | push notification |

## 6. Payment & Billing Flows

### 6.1 Token purchase
1. `WAL-02` → `POST /wallet/orders` → API creates Razorpay order → returns order id.
2. Razorpay checkout (client) → `payment.capture` webhook → API verifies HMAC signature.
3. On success: `payment_orders.status=paid`, ledger `credit` entry, emit `wallet:balance`.
4. `WAL-05` shows success + updated balance + transaction reference.

### 6.2 Gift / paid room / private session (common debit path)
1. Client sends idempotent request with `Idempotency-Key`.
2. Server checks `idem:{key}` → if replay, return previous result.
3. Check balance ≥ cost → create `debit` ledger entry (atomic, unique idempotencyKey).
4. Return updated balance; emit `wallet:balance`.

### 6.3 Private session billing
1. Server starts billing loop on `session:accepted` (or first mediasoup connect).
2. Every minute: `session_billing_ticks` + `debit` entry at `ratePerMinTokens`.
3. If balance < 1 minute: emit low-balance warning; grace period; auto-end if insufficient.
4. On `session:end`: finalize `durationSec` + `totalTokens`; emit `LIVE-06` summary data.

## 7. Pages & Routes (Phase 2 additions)

### 7.1 Viewer (`apps/web`)
| Screen ID | Route |
|-----------|-------|
| LIVE-03 Paid Group Room | `/live/[roomId]/preview` |
| LIVE-04 Private Voice | `/session/voice/[id]` |
| LIVE-05 Private Video | `/session/video/[id]` |
| LIVE-06 Session End | `/session/[id]/summary` |
| WAL-01 Wallet Overview | `/wallet` |
| WAL-02 Buy Tokens | `/wallet/buy` |
| WAL-03 Purchase Confirmation | `/wallet/confirm` |
| WAL-04 Transaction History | `/wallet/history` |
| WAL-05 Payment Result | `/wallet/result` |
| MSG-01 Messages Inbox | `/messages` |
| MSG-02 Conversation | `/messages/[conversationId]` |
| MEM-01 Memberships | `/memberships` |
| MEM-02 Membership Detail | `/memberships/[id]` |
| SOC-02 Followers/Following | `/user/[id]/followers` · `/user/[id]/following` |
| CRE-02 Past Lives | `/creator/[handle]/content` |
| NOT-01 Notifications | `/notifications` |

### 7.2 Creator Studio (`apps/studio`)
| Screen | Route |
|--------|-------|
| Rates & monetization | `/settings/rates` |
| Membership plans | `/memberships` |
| Private session requests | `/sessions` |
| Earnings & payouts | `/earnings` |

## 8. Design System scope (Phase 2 additions)

**Primitives**: `Toggle`, `Select`, `CurrencyInput`, `Stepper`.
**Composite**: `WalletBalance` (normal/low/loading), `TokenPackageCard` (default/selected/popular/disabled), `TransactionRow`, `NotificationItem` (unread/read/action-required), `ConfirmationDialog` (price/balance/deduction), `CallTimer` (billing visible), `CallControls`, `MembershipCard`, `BenefitList`, `GiftPicker`.

## 9. Build Order / Tasks (Phase 2)

1. **M2.1 — Ledger & wallet**: `token_ledger` + `wallet` balance aggregation + idempotency service.
2. **M2.2 — Razorpay**: packages, order create/confirm, webhook verification, payment result.
3. **M2.3 — Gifts**: gift catalog, idempotent gift debit, WS broadcast.
4. **M2.4 — Paid group rooms**: room pricing, purchase → join flow, sold-out/insufficient states.
5. **M2.5 — Private sessions**: request/accept/decline, mediasoup 1:1, billing engine, end/summary.
6. **M2.6 — Memberships**: plans, join, cancel, renewal status.
7. **M2.7 — Messages**: DM inbox + conversation with moderation states.
8. **M2.8 — Notifications**: creation + deep-links + read/unread.
9. **M2.9 — Viewer screens**: WAL-01..05, LIVE-03..06, MSG-01/02, MEM-01/02, SOC-02, CRE-02, NOT-01.
10. **M2.10 — Studio screens + QA**: rates, sessions, earnings, plans; exit-criteria + state pass.

## 10. Definition of Done (Phase 2)

- All paid actions show final token price + balance + deduction before confirmation; success/failure after.
- No double-charge: idempotency verified for gift / order / join / session.
- Balance is always server-confirmed; never client-computed.
- Private session billing is transparent (rate + timer + live usage visible).
- Every Phase 2 screen ships all required states + 3 breakpoints.
- Build + lint + typecheck pass; README updated.
