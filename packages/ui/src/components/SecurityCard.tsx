import type { ReactNode } from 'react';
import { cn } from '../cn';

export interface SecurityCardProps {
  title: string;
  description?: string;
  danger?: boolean;
  children?: ReactNode;
  action?: ReactNode;
}

export function SecurityCard({ title, description, danger, children, action }: SecurityCardProps) {
  return (
    <section className={cn('fl-security-card', danger && 'fl-security-card--danger')}>
      <div className="fl-security-card__head">
        <div>
          <h3 className="fl-security-card__title">{title}</h3>
          {description ? <p className="fl-security-card__desc">{description}</p> : null}
        </div>
        {action}
      </div>
      {children ? <div className="fl-security-card__body">{children}</div> : null}
    </section>
  );
}
