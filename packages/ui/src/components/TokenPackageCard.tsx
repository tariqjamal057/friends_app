import { cn } from '../cn';
import type { TokenPackage } from '@friend-live/contracts';

export interface TokenPackageCardProps {
  pkg: TokenPackage;
  selected?: boolean;
  disabled?: boolean;
  onSelect: (pkg: TokenPackage) => void;
}

export function TokenPackageCard({ pkg, selected, disabled, onSelect }: TokenPackageCardProps) {
  return (
    <button
      type="button"
      onClick={() => onSelect(pkg)}
      disabled={disabled}
      className={cn('fl-card')}
      style={{
        textAlign: 'left',
        cursor: disabled ? 'not-allowed' : 'pointer',
        padding: 'var(--fl-space-4)',
        background: 'var(--fl-neutral-0)',
        font: 'inherit',
        border: selected ? '2px solid var(--fl-brand-600)' : '1px solid var(--fl-neutral-200)',
        opacity: disabled ? 0.5 : 1,
        width: '100%',
      }}
    >
      {pkg.popular ? (
        <span
          className="fl-badge"
          style={{
            background: 'var(--fl-token-bg)',
            color: 'var(--fl-token-ink)',
            marginBottom: 'var(--fl-space-2)',
          }}
        >
          Popular
        </span>
      ) : null}
      <div style={{ fontWeight: 700, fontSize: 'var(--fl-font-lg)' }}>{pkg.name}</div>
      <div
        className="fl-num"
        style={{ fontSize: 'var(--fl-font-xl)', fontWeight: 700, margin: 'var(--fl-space-2) 0' }}
      >
        {pkg.tokens.toLocaleString()}{' '}
        <span style={{ fontSize: 'var(--fl-font-sm)', color: 'var(--fl-neutral-500)', fontFamily: 'var(--fl-font-family)' }}>
          tokens
        </span>
      </div>
      {pkg.bonusTokens > 0 ? (
        <div className="fl-num" style={{ fontSize: 'var(--fl-font-xs)', color: 'var(--fl-success-500)' }}>
          +{pkg.bonusTokens.toLocaleString()} bonus tokens
        </div>
      ) : null}
      <div className="fl-num" style={{ fontSize: 'var(--fl-font-md)', color: 'var(--fl-neutral-700)' }}>
        ₹{pkg.priceInr.toLocaleString()}
      </div>
    </button>
  );
}
