import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { cn } from '../cn';

export interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  /** Accessible label; the control is icon-only by design. */
  label: string;
  /** Marks a toggled-on state (e.g. mic live, broadcast paused). */
  active?: boolean;
  /** Destructive intent (e.g. end stream). */
  danger?: boolean;
  children: ReactNode;
}

/**
 * Round, icon-only control for overlaying media surfaces (video controls).
 * Contrast comes from the dark scrim background so icons stay legible on
 * any stream, light or dark.
 */
export function IconButton({ label, active, danger, className, type, children, ...rest }: IconButtonProps) {
  return (
    <button
      type={type ?? 'button'}
      className={cn('fl-icon-btn', active && 'fl-icon-btn--active', danger && 'fl-icon-btn--danger', className)}
      aria-label={label}
      title={label}
      {...rest}
    >
      {children}
    </button>
  );
}
