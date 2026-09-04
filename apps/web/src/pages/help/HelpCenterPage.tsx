import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Button, EmptyState, ErrorState, Input, PageHeader, Skeleton } from '@friend-live/ui';
import { helpApi } from '../../api/resources';
import { useApi } from '../../lib/useApi';

export function HelpCenterPage() {
  const navigate = useNavigate();
  const categories = useApi(() => helpApi.categories());
  const articles = useApi(() => helpApi.articles());
  const [query, setQuery] = useState('');
  const [activeCategory, setActiveCategory] = useState<string | undefined>();

  const filtered = (articles.data ?? []).filter((a) => {
    const matchesCategory = !activeCategory || a.categoryId === activeCategory;
    const matchesQuery =
      !query ||
      a.title.toLowerCase().includes(query.toLowerCase());
    return matchesCategory && matchesQuery;
  });

  return (
    <div className="fl-page fl-page--md">
      <div className="fl-toolbar">
        <PageHeader title="Help center" subtitle="Guides and answers, plus a direct line to support." />
        <Button size="sm" onClick={() => navigate('/help/ticket')}>
          Contact support
        </Button>
      </div>

      <Input
        label="Search help articles"
        placeholder="Search by title…"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />

      {categories.loading ? (
        <Skeleton height={48} />
      ) : (
        <div className="fl-row fl-row--wrap">
          <button
            type="button"
            className={`fl-badge ${!activeCategory ? 'fl-badge--live' : 'fl-badge--neutral'}`}
            style={{ cursor: 'pointer', border: 'none', padding: '6px 14px' }}
            onClick={() => setActiveCategory(undefined)}
          >
            All topics
          </button>
          {(categories.data ?? []).map((c) => (
            <button
              key={c.id}
              type="button"
              className={`fl-badge ${activeCategory === c.id ? 'fl-badge--live' : 'fl-badge--neutral'}`}
              style={{ cursor: 'pointer', border: 'none', padding: '6px 14px' }}
              onClick={() => setActiveCategory(c.id)}
            >
              {c.name} ({c.articleCount})
            </button>
          ))}
        </div>
      )}

      {articles.loading ? (
        <div className="fl-stack">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} height={56} />
          ))}
        </div>
      ) : articles.error ? (
        <ErrorState message={articles.error} retryLabel="Retry" onRetry={articles.refetch} />
      ) : filtered.length === 0 ? (
        <EmptyState
          title="No matching articles"
          description="Try a different search or ask support directly."
          actionLabel="Contact support"
          onAction={() => navigate('/help/ticket')}
        />
      ) : (
        <div className="fl-stack">
          {filtered.map((a) => (
            <Link key={a.id} to={`/help/articles/${a.slug}`} className="fl-card fl-card--interactive" style={{ textDecoration: 'none', color: 'inherit' }}>
              <div className="fl-card__body fl-row fl-row--between">
                <span>{a.title}</span>
                <span className="fl-muted" style={{ fontSize: 'var(--fl-font-xs)' }}>{a.categoryName}</span>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
