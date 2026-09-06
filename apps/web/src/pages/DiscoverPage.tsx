import { useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Button, EmptyState, ErrorState, Modal, PageHeader, Skeleton } from '@friend-live/ui';
import { LiveRoomCard } from '../components/LiveRoomCard';
import { FilterSidebar, DEFAULT_DISCOVER_FILTERS } from '../components/FilterSidebar';
import type { ActiveDiscoverFilters } from '../components/FilterSidebar';
import { discoverApi, discoveryApi } from '../api/resources';
import type { UpcomingStream } from '../api/resources';
import { useApi } from '../lib/useApi';

function paramsToFilters(params: URLSearchParams): ActiveDiscoverFilters {
  return {
    category: params.get('category') ?? undefined,
    subcategory: params.get('subcategory') ?? undefined,
    sort: params.get('sort') ?? DEFAULT_DISCOVER_FILTERS.sort,
    language: params.get('language') ?? undefined,
    maxPrice: params.get('maxPrice') ? Number(params.get('maxPrice')) : undefined,
    live: params.get('live') === 'true',
    country: params.get('country') ?? undefined,
    ageGroup: params.get('ageGroup') ?? undefined,
    ethnicity: params.get('ethnicity') ?? undefined,
    bodyType: params.get('bodyType') ?? undefined,
    hairColor: params.get('hairColor') ?? undefined,
    privateShows: params.get('privateShows') === 'true',
    popular: params.get('popular') === 'true',
  };
}

function filtersToParams(f: ActiveDiscoverFilters): Record<string, string> {
  const p: Record<string, string> = {};
  if (f.category) p.category = f.category;
  if (f.subcategory) p.subcategory = f.subcategory;
  if (f.sort && f.sort !== DEFAULT_DISCOVER_FILTERS.sort) p.sort = f.sort;
  if (f.language) p.language = f.language;
  if (f.maxPrice !== undefined) p.maxPrice = String(f.maxPrice);
  if (f.live) p.live = 'true';
  if (f.country) p.country = f.country;
  if (f.ageGroup) p.ageGroup = f.ageGroup;
  if (f.ethnicity) p.ethnicity = f.ethnicity;
  if (f.bodyType) p.bodyType = f.bodyType;
  if (f.hairColor) p.hairColor = f.hairColor;
  if (f.privateShows) p.privateShows = 'true';
  if (f.popular) p.popular = 'true';
  return p;
}

export function DiscoverPage() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const [drawerOpen, setDrawerOpen] = useState(false);

  const active = useMemo(() => paramsToFilters(params), [params]);
  const meta = useApi(() => discoveryApi.filters(), []);
  const feed = useApi(
    () =>
      discoverApi.feed({
        category: active.category,
        subcategory: active.subcategory,
        sort: active.sort,
        language: active.language,
        maxPrice: active.maxPrice,
        live: active.live || undefined,
        country: active.country,
        ageGroup: active.ageGroup,
        ethnicity: active.ethnicity,
        bodyType: active.bodyType,
        hairColor: active.hairColor,
        privateShows: active.privateShows || undefined,
        popular: active.popular || undefined,
      }),
    [
      active.category,
      active.subcategory,
      active.sort,
      active.language,
      active.maxPrice,
      active.live,
      active.country,
      active.ageGroup,
      active.ethnicity,
      active.bodyType,
      active.hairColor,
      active.privateShows,
      active.popular,
    ],
  );

  const applyFilters = (next: ActiveDiscoverFilters) => {
    setParams(filtersToParams(next), { replace: false });
  };

  const metaCategories = meta.data?.categories ?? [];
  const activeCategory = metaCategories.find((c) => c.slug === active.category);
  const activeSub = activeCategory?.subcategories.find((s) => s.slug === active.subcategory);
  const heading = activeSub?.name ?? activeCategory?.name ?? (active.live ? 'Live now' : 'All streams');
  const upcoming: UpcomingStream[] = feed.data?.upcoming ?? [];

  const sidebar = <FilterSidebar meta={meta.data} active={active} onChange={applyFilters} />;

  return (
    <div className="fl-page fl-discover">
      <div className="fl-discover__aside">{sidebar}</div>

      <main className="fl-discover__main">
        <div className="fl-toolbar">
          <PageHeader
            title={activeSub ? `${activeSub.name}` : heading === 'All streams' ? 'Discover' : heading}
            subtitle={
              activeCategory
                ? `In ${activeCategory.name}${feed.data ? ` · ${feed.data.items.length} streams` : ''}`
                : undefined
            }
          />
          <Button
            variant="secondary"
            size="sm"
            className="fl-discover__filter-btn"
            onClick={() => setDrawerOpen(true)}
          >
            Filters ▾
          </Button>
        </div>

        {upcoming.length > 0 ? (
          <section className="fl-upcoming">
            <h2 className="fl-eyebrow">Upcoming in this category</h2>
            <div className="fl-row fl-row--wrap">
              {upcoming.map((u) => (
                <button
                  key={u.id}
                  type="button"
                  className="fl-chip-btn"
                  title={u.description ?? undefined}
                  onClick={() => u.creatorHandle && navigate(`/creator/${u.creatorHandle}`)}
                >
                  🗓 {u.title} · {new Date(u.scheduledAt).toLocaleString()}
                </button>
              ))}
            </div>
          </section>
        ) : null}

        {meta.loading || feed.loading ? (
          <div className="fl-grid">
            {Array.from({ length: 6 }).map((_, i) => (
              <Skeleton key={i} height={200} />
            ))}
          </div>
        ) : feed.error ? (
          <ErrorState message={feed.error} retryLabel="Retry" onRetry={feed.refetch} />
        ) : !feed.data || feed.data.items.length === 0 ? (
          <EmptyState
            title="No streams match"
            description="Try loosening your filters or exploring another category."
            actionLabel="Clear filters"
            onAction={() => applyFilters({ ...DEFAULT_DISCOVER_FILTERS })}
          />
        ) : (
          <div className="fl-grid">
            {feed.data.items.map((room) => (
              <LiveRoomCard key={room.id} room={room} onClick={() => navigate(`/live/${room.id}`)} />
            ))}
          </div>
        )}
      </main>

      <Modal open={drawerOpen} onClose={() => setDrawerOpen(false)} title="Filter streams">
        <div className="fl-discover-drawer">
          {sidebar}
          <div className="fl-discover-drawer__footer">
            <Button onClick={() => setDrawerOpen(false)}>Show results</Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
