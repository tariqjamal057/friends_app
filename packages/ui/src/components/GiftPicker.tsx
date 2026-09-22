import type { GiftCatalogItem, TipAmountOption } from '@friend-live/contracts';

export interface GiftPickerProps {
  catalog: GiftCatalogItem[];
  /** Creator-configured tip presets shown beside the global gift catalogue. */
  customAmounts?: TipAmountOption[];
  disabled?: boolean;
  onSend: (gift: GiftCatalogItem) => void;
  /** Tap a creator-defined tip preset (no catalogue gift involved). */
  onSendCustom?: (amountTokens: number) => void;
}

export function GiftPicker({ catalog, customAmounts, disabled, onSend, onSendCustom }: GiftPickerProps) {
  return (
    <div className="fl-row" style={{ flexWrap: 'wrap', gap: 'var(--fl-space-2)' }}>
      {catalog.map((gift) => (
        <button
          key={gift.id}
          type="button"
          disabled={disabled}
          onClick={() => onSend(gift)}
          title={`${gift.name} — ${gift.tokenPrice} tokens`}
          className="fl-card"
          style={{
            cursor: disabled ? 'not-allowed' : 'pointer',
            padding: 'var(--fl-space-2)',
            opacity: disabled ? 0.5 : 1,
            minWidth: 56,
            textAlign: 'center',
            background: 'var(--fl-neutral-0)',
            font: 'inherit',
          }}
        >
          <div style={{ fontSize: 'var(--fl-font-lg)' }}>{gift.iconUrl ?? '🎁'}</div>
          <div style={{ fontSize: 'var(--fl-font-xs)', color: 'var(--fl-neutral-500)' }}>{gift.tokenPrice}</div>
        </button>
      ))}
      {(customAmounts ?? []).map((tip) => (
        <button
          key={`custom-${tip.amountTokens}`}
          type="button"
          disabled={disabled || !onSendCustom}
          onClick={() => onSendCustom?.(tip.amountTokens)}
          title={`${tip.label ?? 'Tip'} — ${tip.amountTokens} tokens`}
          className="fl-card"
          style={{
            cursor: disabled || !onSendCustom ? 'not-allowed' : 'pointer',
            padding: 'var(--fl-space-2)',
            opacity: disabled ? 0.5 : 1,
            minWidth: 56,
            textAlign: 'center',
            background: 'var(--fl-neutral-0)',
            font: 'inherit',
          }}
        >
          <div style={{ fontSize: 'var(--fl-font-lg)' }}>{tip.iconUrl ?? '💠'}</div>
          <div style={{ fontSize: 'var(--fl-font-xs)', color: 'var(--fl-neutral-500)' }}>{tip.amountTokens}</div>
        </button>
      ))}
    </div>
  );
}
