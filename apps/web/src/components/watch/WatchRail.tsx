import { useEffect, useState, type ReactNode } from 'react';
import { ErrorState, Skeleton } from '@friend-live/ui';

export interface WatchRailProps<T> {
  title: string;
  subtitle?: string;
  items: T[];
  /** Stable identity for the item list — a new one resets to page one. */
  listKey: string;
  pageSize?: number;
  loading?: boolean;
  error?: string | null;
  onRetry?: () => void;
  emptyLabel: string;
  renderItem: (item: T) => ReactNode;
}

/**
 * Paginated card rail for below-the-fold discovery. Paging is client-side
 * over one fetched batch: a live room grid is a shallow, cheap list, and a
 * page per page of dots keeps the surface from growing without bound as the
 * catalogue grows.
 */
export function WatchRail<T>({
  title,
  subtitle,
  items,
  listKey,
  pageSize = 6,
  loading,
  error,
  onRetry,
  emptyLabel,
  renderItem,
}: WatchRailProps<T>) {
  const [page, setPage] = useState(0);
  const pages = Math.max(1, Math.ceil(items.length / pageSize));

  useEffect(() => {
    setPage(0);
  }, [listKey]);

  // A shrinking list (stream ended, filter changed) can strand the viewer on
  // a page that no longer exists.
  const safePage = Math.min(page, pages - 1);
  const visible = items.slice(safePage * pageSize, safePage * pageSize + pageSize);

  return (
    <section aria-label={title}>
      <div className="fl-watch__section-head">
        <div>
          <h2 className="fl-watch__section-title">{title}</h2>
          {subtitle ? <p className="fl-watch__section-sub">{subtitle}</p> : null}
        </div>
      </div>

      {error && !items.length ? (
        <ErrorState message={error} retryLabel="Retry" onRetry={onRetry} />
      ) : loading && !items.length ? (
        <Skeleton height={180} />
      ) : items.length === 0 ? (
        <p className="fl-watch__section-sub">{emptyLabel}</p>
      ) : (
        <>
          <div className="fl-watch__grid-cards">{visible.map(renderItem)}</div>
          {pages > 1 ? (
            <div className="fl-watch__dots" role="tablist" aria-label={`${title} pages`}>
              {Array.from({ length: pages }, (_, index) => (
                <button
                  key={index}
                  type="button"
                  role="tab"
                  aria-selected={index === safePage}
                  aria-label={`Page ${index + 1} of ${pages}`}
                  className={`fl-watch__dot${index === safePage ? ' fl-watch__dot--active' : ''}`}
                  onClick={() => setPage(index)}
                />
              ))}
            </div>
          ) : null}
        </>
      )}
    </section>
  );
}
