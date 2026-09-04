import type { LedgerDirection, LedgerReason } from '../enums';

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

export interface WalletOverview {
  balance: number;
  recent: TokenLedgerEntry[];
}
