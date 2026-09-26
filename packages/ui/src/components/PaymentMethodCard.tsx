import type { ReactNode } from 'react';
import { cn } from '../cn';

export interface PaymentMethodCardProps {
  label: ReactNode;
  description?: ReactNode;
  /**
   * Leading glyph. Passed as a node so this package stays free of an icon
   * dependency — callers pass whatever their app already uses (lucide).
   */
  icon?: ReactNode;
  /** Trailing check glyph; omit to render nothing in the check slot. */
  check?: ReactNode;
  selected?: boolean;
  disabled?: boolean;
  onSelect?: () => void;
  className?: string;
}

/**
 * A selectable payment method. Only one gateway is ever offered today, so this
 * reads as a confirmation row rather than a picker — the selection treatment
 * still matches the package tiles so the step does not look unfinished.
 */
export function PaymentMethodCard({
  label,
  description,
  icon,
  check,
  selected = false,
  disabled = false,
  onSelect,
  className,
}: PaymentMethodCardProps) {
  const interactive = Boolean(onSelect) && !disabled;
  const content = (
    <>
      {icon ? <span className="fl-method-card__icon">{icon}</span> : null}
      <span>
        <span className="fl-method-card__label">{label}</span>
        {description ? <span className="fl-method-card__desc">{description}</span> : null}
      </span>
      {check ? <span className="fl-method-card__check">{check}</span> : null}
    </>
  );

  if (!interactive) {
    return (
      <div
        className={cn('fl-method-card', selected && 'fl-method-card--selected', className)}
        aria-current={selected || undefined}
      >
        {content}
      </div>
    );
  }

  return (
    <button
      type="button"
      className={cn('fl-method-card', selected && 'fl-method-card--selected', className)}
      aria-pressed={selected}
      disabled={disabled}
      onClick={onSelect}
    >
      {content}
    </button>
  );
}
