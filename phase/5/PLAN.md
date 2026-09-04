# Phase 5 — Cam-platform UX (Stripchat-style, for normal creators)

## Context

Friend Live already implements the structural core of a cam platform: free public streams,
token wallet (Razorpay top-ups), per-minute paid 1:1 calls with two-way video, ticketed
private groups, follow system, live-preview grid and discovery filters.

What it lacks is the monetization loop that defines the experience: **tipping in the public
chat**. The backend flow exists end-to-end (`gift:send` socket → ledger debit → `gift:received`
room broadcast) but the viewer UI shows "Gift picker coming soon" toasts, tips never appear in
the chat feed, and there is no visual celebration. A ready `GiftPicker` component sits unused
in packages/ui.

Scope decision (user): build the tipping slice first ("Tips only"); goals widget, top-tippers
persistence, follower go-live notifications and server-side thumbnails are deferred to later
phases.

## 5A — Public tipping, end-to-end

### Backend
- B1 `GiftsService.send()`:
  - Persist every public-room gift as a `Message` with `kind: 'gift'` and JSON content
    `{giftId, giftName, iconUrl, amountTokens}` on the room conversation → tips show up in
    backlog / reconnect cursors like any chat line.
  - Enrich the `InternalEvent.GiftSent` payload with `giftName`, `iconUrl`, `senderName`
    (displayName ?? 'someone') so clients render instantly without catalog/user lookups.
- B2 `EventsGateway.onGiftSent`: forward enriched fields on `gift:received`.
- B3 Contracts: extend `gift:received` WS type accordingly.

### Frontend (viewer)
- F1 `liveSession.ts`: reducer gains `topTippers` (session aggregation, top 5 by total tokens)
  and transient `tips` animation feed; new actions `tip` / `tipExpired`. Chat dedupe stays
  id-based (`chat:message` renders the bubble, `gift:received` drives celebration).
- F2 `useLiveRoom.ts`: acked `sendGift(giftId)` via shared socket; `gift:received` listener.
- F3 `LiveRoomPage.tsx`:
  - Wire both "Send gift"/"Gift" buttons to a GiftPicker modal (catalog from `giftsApi.catalog`).
  - On send success: toast; `INSUFFICIENT_BALANCE` opens the existing InsufficientBalanceDialog;
    other errors toast.
  - Floating tip animations over the stage, scaled by tier (≥500 big, ≥100 medium).
  - "Top tippers" mini-panel above chat (client-side session aggregate).

### Shared UI
- U1 `ChatMessage`: render `kind === 'gift'` as gold bubble with icon, name, amount
  (safe JSON parse with raw-text fallback) → web AND studio chat feeds celebrate automatically.
- U2 styles.css: gift bubble styling + `fl-tip-float` keyframes.

## Verification
- Workspace lint/typecheck/build green.
- Socket e2e: viewer sends gift in creator's public room → ack ok + balance returned; second
  room member receives BOTH `gift:received` and `chat:message` (kind=gift); late joiner's
  backlog contains the gift message.

## Status (implemented)
- B1/B2/B3 done — gifts persisted as `kind:'gift'` chat messages on public rooms;
  `gift:received` enriched with giftName/iconUrl/senderName.
- F1/F2/F3 done — reducer top-tippers + transient tip feed; acked sendGift; GiftPicker modal,
  floating celebrations (tier-scaled), 🏆 Top tippers panel, InsufficientBalanceDialog wiring,
  "Need more tokens?" link.
- U1/U2 done — shared ChatMessage renders gift bubbles (studio benefits automatically);
  fl-tip-float keyframes + gold bubble styles.
- Verified live against running stack: 100-token tip debited wallet 110→10, creator received
  enriched event + chat line, backlog replay works for late joiners.

## Deferred
- Tip goals (creator-set target, progress broadcast).
- Persistent all-time top tippers (DB-backed leaderboard).
- Follower notifications on manual go-live.
- Server-side thumbnails/posters for grid scaling (media service snapshot route).
