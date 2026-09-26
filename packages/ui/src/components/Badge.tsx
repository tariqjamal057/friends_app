import type { ReactNode } from 'react';
import { cn } from '../cn';

export type BadgeVariant =
  | 'live'
  | 'verified'
  | 'neutral'
  | 'token'
  | 'danger'
  | 'success'
  | 'warning'
  | 'info';

export interface BadgeProps {
  variant?: BadgeVariant;
  children: ReactNode;
}

export function Badge({ variant = 'neutral', children }: BadgeProps) {
  return <span className={cn('fl-badge', `fl-badge--${variant}`)}>{children}</span>;
}
