export interface WatchGiftOption {
  /** Catalogue gift id, or `custom:<amount>` for a creator tip preset. */
  id: string;
  label: string;
  /** Emoji or uploaded sticker URL. */
  icon: string;
  priceTokens: number;
}

export interface WatchGiftTrayProps {
  options: WatchGiftOption[];
  disabled?: boolean;
  onSelect: (option: WatchGiftOption) => void;
}

/**
 * Inline gift rail above the composer. One tap sends — the balance check
 * and the celebration both live in the page, this only renders the choices.
 */
export function WatchGiftTray({ options, disabled, onSelect }: WatchGiftTrayProps) {
  if (options.length === 0) return null;
  return (
    <div className="fl-watch__tray fl-watch__tray--scroll" aria-label="Send a gift">
      {options.map((option) => (
        <button
          key={option.id}
          type="button"
          className="fl-watch__gift"
          disabled={disabled}
          title={`${option.label} — ${option.priceTokens.toLocaleString()} tokens`}
          onClick={() => onSelect(option)}
        >
          <span className="fl-watch__gift-icon" aria-hidden="true">
            {option.icon}
          </span>
          <span className="fl-watch__gift-price fl-watch__num">{option.priceTokens.toLocaleString()}</span>
        </button>
      ))}
    </div>
  );
}
