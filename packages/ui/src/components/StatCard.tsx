import type { HTMLAttributes, ReactNode } from 'react';
import { cn } from '../cn';

export function StatGrid({
  className,
  children,
  ...rest
}: HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cn('fl-stat-grid', className)} {...rest}>
      {children}
    </div>
  );
}

export interface StatCardProps {
  label: ReactNode;
  value: ReactNode;
  hint?: ReactNode;
  tone?: 'default' | 'success' | 'warning' | 'danger' | 'brand' | 'token';
}

export function StatCard({ label, value, hint, tone = 'default' }: StatCardProps) {
  return (
    <div className={cn('fl-stat', tone !== 'default' && `fl-stat--${tone}`)}>
      <span className="fl-stat__label">{label}</span>
      <span className="fl-stat__value">{value}</span>
      {hint ? <span className="fl-stat__hint">{hint}</span> : null}
    </div>
  );
}
