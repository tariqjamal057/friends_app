import type { ReactNode } from 'react';
import { Button } from './Button';

export interface EmptyStateProps {
  title: string;
  description?: string;
  actionLabel?: string;
  onAction?: () => void;
  children?: ReactNode;
}

export function EmptyState({ title, description, actionLabel, onAction, children }: EmptyStateProps) {
  return (
    <div className="fl-state">
      <h3 className="fl-state__title">{title}</h3>
      {description ? <p className="fl-state__body">{description}</p> : null}
      {actionLabel && onAction ? <Button onClick={onAction}>{actionLabel}</Button> : null}
      {children}
    </div>
  );
}

export interface ErrorStateProps {
  title?: string;
  message: string;
  retryLabel?: string;
  onRetry?: () => void;
}

export function ErrorState({ title = 'Something went wrong', message, retryLabel, onRetry }: ErrorStateProps) {
  return (
    <div className="fl-state" role="alert">
      <h3 className="fl-state__title">{title}</h3>
      <p className="fl-state__body">{message}</p>
      {retryLabel && onRetry ? (
        <Button variant="secondary" onClick={onRetry}>
          {retryLabel}
        </Button>
      ) : null}
    </div>
  );
}
