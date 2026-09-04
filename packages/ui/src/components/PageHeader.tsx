import type { ReactNode } from 'react';

export interface PageHeaderProps {
  title: ReactNode;
  subtitle?: ReactNode;
  /** Buttons/links aligned to the right; wraps below the title on phones. */
  actions?: ReactNode;
}

export function PageHeader({ title, subtitle, actions }: PageHeaderProps) {
  return (
    <div className="fl-page-header">
      <div className="fl-page-header__copy">
        <h1 className="fl-page-title">{title}</h1>
        {subtitle ? <p className="fl-page-subtitle">{subtitle}</p> : null}
      </div>
      {actions ? <div className="fl-page-header__actions">{actions}</div> : null}
    </div>
  );
}
