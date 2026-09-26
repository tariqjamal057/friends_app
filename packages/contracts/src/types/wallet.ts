import type { LedgerDirection, LedgerReason, PayoutMethod, PayoutStatus } from '../enums';
import type { PaymentOrderStatus } from '../enums';

export interface TokenLedgerEntry {
  id: string;
  direction: LedgerDirection;
  amountTokens: number;
  reason: LedgerReason;
  refType?: string | null;
  refId?: string | null;
  balanceAfter: number;
  createdAt: string;
}

/** How a ledger row was funded, derived from its `refType`/`refId` link. */
export type TransactionMethod = 'razorpay' | 'wallet' | 'mock';

/** Coarse history filter; `reason` narrows it further when both are sent. */
export type TransactionFilter = 'all' | 'credits' | 'debits' | 'purchases';

/**
 * Status shown in the history table. Purchase rows mirror the linked
 * `PaymentOrder`; every other row is a settled ledger movement.
 */
export type TransactionStatus = PaymentOrderStatus | 'settled';

export interface WalletTransactionRow extends TokenLedgerEntry {
  method: TransactionMethod;
  status: TransactionStatus;
  /** Set when the row was produced by a token purchase. */
  orderId?: string | null;
}

export interface WalletOverview {
  balance: number;
  recent: TokenLedgerEntry[];
}

/**
 * The stat strip above the wallet tabs. Every figure is computed server-side
 * from the ledger and its daily rollups — the client never derives money.
 */
export interface WalletSummary {
  balance: number;
  /** Viewer debits in the current calendar month (UTC). */
  spentThisMonth: number;
  /** Creator revenue credited to this user, all time. */
  earningsTotal: number;
  /** Creator revenue credited to this user in the current calendar month (UTC). */
  earningsThisMonth: number;
  pendingPayoutTokens: number;
  /** Zero until an admin settles the payout, so clients can render an em dash. */
  pendingPayoutInr: number;
  lastTopUpAt: string | null;
  /** Server-derived rupees-per-token, from the cheapest active package. */
  tokenRateInr: number;
  /** Balance minus tokens already committed to open payouts. */
  withdrawableTokens: number;
  payoutMinTokens: number;
}

/**
 * Per-reason creator revenue. Mirrors `GET /studio/earnings` so both apps read
 * the same `earnings_daily` rollups.
 */
export interface CreatorEarnings {
  gifts: number;
  sessions: number;
  memberships: number;
  groupRooms: number;
  total: number;
  monthTotal: number;
}

export interface PayoutRequest {
  id: string;
  creatorId: string;
  amountInr: number;
  tokens: number | null;
  status: PayoutStatus;
  method: PayoutMethod;
  destination: string | null;
  reference: string | null;
  period: string;
  notes: string | null;
  requestedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PayoutRequestInput {
  amountTokens: number;
  method: PayoutMethod;
  destination?: string;
}
