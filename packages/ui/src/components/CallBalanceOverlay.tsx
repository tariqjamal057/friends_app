export interface CallBalanceOverlayProps {
  /** Current token balance of the paying viewer. */
  balance: number;
  /** Per-minute rate, used to derive the "insufficient" warning. */
  ratePerMinTokens?: number;
  /** Explicitly flag the call as low/out of credit. */
  low?: boolean;
}

/**
 * Live balance readout rendered on top of a call video. Shows the remaining
 * tokens and a warning when credit is about to run out.
 */
export function CallBalanceOverlay({ balance, ratePerMinTokens = 0, low = false }: CallBalanceOverlayProps) {
  const insufficient = low || (ratePerMinTokens > 0 && balance < ratePerMinTokens);
  return (
    <div
      style={{
        position: 'absolute',
        top: 12,
        right: 12,
        display: 'flex',
        flexDirection: 'column',
        gap: 4,
        alignItems: 'flex-end',
        zIndex: 5,
      }}
    >
      <span
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: 6,
          background: 'rgba(15, 12, 20, 0.72)',
          color: '#fff',
          fontSize: 'var(--fl-font-sm)',
          fontWeight: 600,
          padding: '4px 10px',
          borderRadius: 9999,
        }}
      >
        <span
          style={{
            width: 8,
            height: 8,
            borderRadius: 9999,
            background: insufficient ? 'var(--fl-warning-500)' : 'var(--fl-success-500)',
            flexShrink: 0,
          }}
          aria-hidden="true"
        />
        <span className="fl-num">Balance: {balance.toLocaleString()}</span> tokens
      </span>
      {insufficient ? (
        <span
          style={{
            background: 'rgba(15, 12, 20, 0.72)',
            color: 'var(--fl-accent-400, #ffc46b)',
            fontSize: 'var(--fl-font-sm)',
            fontWeight: 600,
            padding: '4px 10px',
            borderRadius: 8,
          }}
        >
          Out of credit — call ending
        </span>
      ) : null}
    </div>
  );
}
