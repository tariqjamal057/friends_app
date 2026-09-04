import { Spinner } from './Spinner';

export interface WalletBalanceProps {
  balance: number;
  state: 'normal' | 'low' | 'loading';
}

/**
 * The wallet's money voice: a large amber mono numeral on an ink card.
 * Gold reads as value; the tabular figures keep the balance steady while
 * it changes.
 */
export function WalletBalance({ balance, state }: WalletBalanceProps) {
  const low = state === 'low';
  return (
    <div
      className="fl-card"
      style={{
        padding: 'var(--fl-space-5)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 'var(--fl-space-4)',
        borderColor: low ? 'var(--fl-warning-500)' : undefined,
      }}
    >
      <div>
        <div className="fl-eyebrow" style={{ margin: 0 }}>
          Token balance
        </div>
        <div
          className="fl-num"
          style={{
            fontSize: 'var(--fl-font-xxl)',
            fontWeight: 600,
            letterSpacing: '-0.02em',
            marginTop: 'var(--fl-space-1)',
            color: low ? 'var(--fl-warning-600)' : 'var(--fl-accent-text)',
          }}
        >
          {state === 'loading' ? (
            <Spinner />
          ) : (
            <>
              {balance.toLocaleString()}{' '}
              <span
                style={{
                  fontSize: 'var(--fl-font-sm)',
                  fontWeight: 500,
                  fontFamily: 'var(--fl-font-family)',
                  letterSpacing: 0,
                }}
              >
                tokens
              </span>
            </>
          )}
        </div>
        {low ? (
          <div style={{ fontSize: 'var(--fl-font-xs)', color: 'var(--fl-warning-600)', marginTop: 'var(--fl-space-1)' }}>
            Low balance — top up soon
          </div>
        ) : null}
      </div>
    </div>
  );
}
