# Phase 2 — Implementation Plan (Monetization & Social)

> Finalized implementation plan. Builds on Phase 1. See `Readme.md` for the feature spec.

## Confirmed decisions

1. **Mock payments**: `PAYMENT_ENABLED=false` → dummy payment path (skip Razorpay, auto-credit ledger).
2. **Everything is denominated in tokens**; INR only on the buy-token side (`token_packages.priceInr`).
3. **Creator-set pricing** via `CreatorRates` (already in the schema).
4. **Group-room price = per-room override** (`rooms.priceTokens`), defaulting to the creator's `groupRoomPriceTokens` when not overridden.

## Pricing / token model

- **Rates screen** (`/settings/rates` → `PUT /studio/rates`) is the single source of truth:
  - `groupRoomPriceTokens` (default; one-time per entry)
  - `voiceRatePerMinTokens` (tokens / minute)
  - `videoRatePerMinTokens` (tokens / minute)
- **Go Live** lets the creator override the group-room price per room → `rooms.priceTokens`.
- **Viewer** buys token packages (INR → tokens into ledger), then spends tokens on gifts / group-room entry / session minutes / memberships.
- **Earnings** = token sums from gifts + sessions + memberships + group-room entries (INR payout deferred to Phase 3).

## Env config

Add to `apps/api/.env.example` + `apps/api/.env`:

```
PAYMENT_ENABLED=false            # false = dummy payments (no Razorpay)
RAZORPAY_KEY_ID=
RAZORPAY_KEY_SECRET=
RAZORPAY_WEBHOOK_SECRET=
```

## Database (Prisma)

New enums: `LedgerDirection`, `LedgerReason`, `PaymentOrderStatus`, `PrivateSessionStatus`, `MembershipStatus`, `MembershipPeriod`, `NotificationType`; extend `MessageKind` (+`gift`) and `MessageStatus` (+`delivered`/`read`).

New models: `TokenLedger`, `TokenPackage`, `PaymentOrder`, `GiftCatalog`, `Gift`, `PrivateSession`, `SessionBillingTick`, `MembershipPlan`, `Membership`, `Notification` (+ `User` backrefs).

Seed: token packages, gift catalog, demo `CreatorRates` values.

## Contracts

`enums.ts` + new type files (`wallet`, `payment`, `gift`, `session`, `membership`, `notification`) + extend `chat.ts` and `ws.ts`.

## Backend modules

- `wallet` — `LedgerService` (idempotent credit/debit + derived balance), `GET /wallet`, `GET /wallet/transactions`, `GET /wallet/transactions/:id`.
- `payments` — `RazorpayProvider` (real + mock), `GET /wallet/packages`, `POST /wallet/orders`, `POST /wallet/orders/:id/confirm`, `POST /wallet/webhook`.
- `gifts` — `GET /gifts/catalog`, `POST /streams/:id/gift`, WS broadcast.
- `sessions` — request/accept/decline/end/reconnect/history + `SessionBillingService` (per-minute tick).
- `memberships` — plans/join/cancel/renewal status.
- `messages` — DM inbox + conversation + block/archive/read.
- `notifications` — list/read/read-all + creation service.
- Extend `studio` (`earnings`, `session-requests`, `rates`, `plans`) and `events.gateway.ts` + `events.ts`.

## Frontend

- `packages/ui`: primitives `Toggle`, `Select`, `CurrencyInput`, `Stepper`; composites `WalletBalance`, `TokenPackageCard`, `TransactionRow`, `ConfirmationDialog`, `NotificationItem`, `CallTimer`, `CallControls`, `MembershipCard`, `BenefitList`, `GiftPicker`.
- `apps/web`: new API resources, hooks (`useWallet`, `useSession`, `useConversation`, `useNotifications`), `lib/razorpay.ts`, routes/pages WAL-01..05, LIVE-03..06, MSG-01/02, MEM-01/02, SOC-02, CRE-02, NOT-01, nav updates.
- `apps/studio`: Rates, Memberships, Sessions, Earnings screens + Go Live per-room price override + nav updates.

## Build order

1. M2.1 Ledger & wallet
2. M2.2 Payments (mock-first)
3. M2.3 Gifts
4. M2.4 Paid group rooms (per-room price)
5. M2.5 Private sessions (per-min billing)
6. M2.6 Memberships
7. M2.7 Messages (DMs)
8. M2.8 Notifications
9. M2.9 Viewer screens
10. M2.10 Studio screens + QA

## Verification

`pnpm db:generate && pnpm db:migrate && pnpm db:seed`, then `pnpm lint`, `pnpm typecheck`, `pnpm build`; manual pass of all `Readme.md §1` exit criteria with `PAYMENT_ENABLED=false`.
