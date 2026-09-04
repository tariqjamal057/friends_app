import type { TokenLedgerEntry } from '@friend-live/contracts';

const REASON_LABELS: Record<string, string> = {
  purchase: 'Token purchase',
  gift: 'Gift',
  group_room: 'Paid room',
  private_session: 'Private session',
  membership: 'Membership',
  refund: 'Refund',
  bonus: 'Bonus',
  promo: 'Promo',
};

export interface TransactionRowProps {
  entry: TokenLedgerEntry;
}

export function TransactionRow({ entry }: TransactionRowProps) {
  const isCredit = entry.direction === 'credit';
  return (
    <div
      className="fl-row"
      style={{
        justifyContent: 'space-between',
        padding: 'var(--fl-space-3) 0',
        borderBottom: '1px solid var(--fl-neutral-100)',
      }}
    >
      <div className="fl-stack" style={{ gap: 2 }}>
        <span style={{ fontWeight: 600 }}>{REASON_LABELS[entry.reason] ?? entry.reason}</span>
        <span style={{ fontSize: 'var(--fl-font-xs)', color: 'var(--fl-neutral-500)' }}>
          {new Date(entry.createdAt).toLocaleString()}
        </span>
      </div>
      <div style={{ textAlign: 'right' }}>
        <div
          className="fl-num"
          style={{
            fontWeight: 600,
            color: isCredit ? 'var(--fl-success-500)' : 'var(--fl-neutral-900)',
          }}
        >
          {isCredit ? '+' : '−'}
          {entry.amountTokens.toLocaleString()}
        </div>
        <div className="fl-num" style={{ fontSize: 'var(--fl-font-xs)', color: 'var(--fl-neutral-500)' }}>
          bal {entry.balanceAfter.toLocaleString()}
        </div>
      </div>
    </div>
  );
}
