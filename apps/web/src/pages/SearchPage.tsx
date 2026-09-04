import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { EmptyState, ErrorState, Input, PageHeader, Skeleton } from '@friend-live/ui';
import { discoverApi } from '../api/resources';
import { useApi } from '../lib/useApi';

export function SearchPage() {
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const [input, setInput] = useState(params.get('q') ?? '');
  const q = params.get('q') ?? '';
  const { data, loading, error } = useApi(() => discoverApi.search(q), [q]);

  function runSearch() {
    if (input.trim()) setParams({ q: input.trim() });
  }

  return (
    <div className="fl-page">
      <PageHeader title="Search" />
      <div className="fl-row">
        <Input
          label="Search"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') runSearch();
          }}
          placeholder="Search creators, live streams, categories"
        />
      </div>

      {loading ? (
        <div className="fl-stack" style={{ marginTop: 'var(--fl-space-4)' }}>
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} height={56} />
          ))}
        </div>
      ) : error ? (
        <ErrorState message={error} />
      ) : !q ? (
        <EmptyState title="Search for something" description="Try a creator name or category." />
      ) : !data || data.length === 0 ? (
        <EmptyState title="No results" description={`Nothing matched "${q}".`} />
      ) : (
        <div className="fl-stack" style={{ marginTop: 'var(--fl-space-4)' }}>
          {data.map((r) => (
            <div
              key={`${r.type}-${r.id}`}
              className="fl-card"
              role="button"
              tabIndex={0}
              onClick={() => {
                if (r.type === 'live') navigate(`/live/${r.id}`);
                else if (r.type === 'creator') navigate(`/creator/${r.subtitle ?? r.id}`);
              }}
              onKeyDown={(e) => e.key === 'Enter' && navigate(`/live/${r.id}`)}
              style={{ cursor: 'pointer' }}
            >
              <div className="fl-card__body fl-row">
                <strong>{r.title}</strong>
                <span className="fl-muted" style={{ fontSize: 'var(--fl-font-sm)' }}>
                  {r.type}
                </span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
