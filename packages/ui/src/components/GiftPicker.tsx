import type { GiftCatalogItem } from '@friend-live/contracts';

export interface GiftPickerProps {
  catalog: GiftCatalogItem[];
  disabled?: boolean;
  onSend: (gift: GiftCatalogItem) => void;
}

export function GiftPicker({ catalog, disabled, onSend }: GiftPickerProps) {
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
    </div>
  );
}
