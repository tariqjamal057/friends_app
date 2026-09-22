import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Button, CategoryTabs, EmptyState, ErrorState, Modal, PageHeader, Skeleton } from '@friend-live/ui';
import type { HomeSectionFeed, Room } from '@friend-live/contracts';
import { HomeSectionRow, HomeSectionRowSkeleton } from '../components/HomeSectionRow';
import { FilterSidebar, DEFAULT_DISCOVER_FILTERS } from '../components/FilterSidebar';
import type { ActiveDiscoverFilters } from '../components/FilterSidebar';
import { discoveryApi, homeSectionsApi } from '../api/resources';
import { useApi } from '../lib/useApi';
import { useStreamEvents } from '../lib/useStreamEvents';

const ALL_TAB = '__all__';

function paramsToFilters(params: URLSearchParams): ActiveDiscoverFilters {
  return {
    category: params.get('category') ?? undefined,
    subcategory: params.get('subcategory') ?? undefined,
    sort: params.get('sort') ?? DEFAULT_DISCOVER_FILTERS.sort,
    language: params.get('language') ?? undefined,
    live: params.get('live') === 'true',
  };
}

function filtersToParams(f: ActiveDiscoverFilters): Record<string, string> {
  const p: Record<string, string> = {};
  if (f.category) p.category = f.category;
  if (f.subcategory) p.subcategory = f.subcategory;
  if (f.sort && f.sort !== DEFAULT_DISCOVER_FILTERS.sort) p.sort = f.sort;
  if (f.language) p.language = f.language;
  if (f.live) p.live = 'true';
  return p;
}

export function DiscoverPage() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const [drawerOpen, setDrawerOpen] = useState(false);

  const active = paramsToFilters(params);

  const meta = useApi(() => discoveryApi.filters(active.category), [active.category]);

  const [sections, setSections] = useState<HomeSectionFeed[]>([]);
  const [state, setState] = useState<'loading' | 'error' | 'ready'>('loading');
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setState('loading');
    homeSectionsApi
      .all({
        category: active.category,
        language: active.language,
        live: active.live,
        sort: active.sort,
      })
      .then((res) => {
        if (cancelled) return;
        setSections(res.sections);
        setState('ready');
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : 'Failed to load streams');
        setState('error');
      });
    return () => {
      cancelled = true;
    };
  }, [active.category, active.language, active.live, active.sort, reloadKey]);

  // Real-time discovery: a creator going live re-runs the sections (ordering
  // and placement come from the server); a stream ending flips its card to
  // the ended state in place without dropping it; a creator entering/leaving
  // a private engagement patches the card's badge in place — instantly, with
  // no refetch and no page reload.
  useStreamEvents({
    onStarted: () => setReloadKey((k) => k + 1),
    onEnded: (roomId) => {
      const mark = (r: Room): Room => (r.id === roomId ? { ...r, status: 'ended' } : r);
      setSections((ss) => ss.map((s) => ({ ...s, items: s.items.map(mark) })));
    },
    onPresenceUpdate: ({ userId, status }) => {
      const patch = (r: Room): Room =>
        r.creatorId === userId && r.creator.presence !== status
          ? { ...r, creator: { ...r.creator, presence: status as Room['creator']['presence'] } }
          : r;
      setSections((ss) => ss.map((s) => ({ ...s, items: s.items.map(patch) })));
    },
  });

  const applyFilters = (next: ActiveDiscoverFilters) => {
    setParams(filtersToParams(next), { replace: false });
  };

  const selectCategory = (slug: string) => {
    // Tabs behave like pages: "All" returns to the multi-section overview,
    // a gender tab switches to that gender's scoped sections.
    applyFilters({ ...DEFAULT_DISCOVER_FILTERS, category: slug === ALL_TAB ? undefined : slug });
  };

  const metaCategories = meta.data?.categories ?? [];
  const activeCategory = metaCategories.find((c) => c.slug === active.category);
  const tabCategories = [
    { slug: ALL_TAB, name: 'All', icon: undefined as string | null | undefined },
    ...metaCategories.map((c) => ({ slug: c.slug, name: c.name, icon: c.icon })),
  ];
  const activeTab = active.category ?? ALL_TAB;

  const sidebar = <FilterSidebar meta={meta.data} active={active} onChange={applyFilters} />;

  return (
    <div className="fl-page fl-discover">
      <div className="fl-discover__aside">{sidebar}</div>

      <main className="fl-discover__main">
        {tabCategories.length > 1 && (
          <div className="fl-cattabs-wrap">
            <CategoryTabs categories={tabCategories} activeSlug={activeTab} onSelect={selectCategory} />
          </div>
        )}

        <div className="fl-toolbar">
          <PageHeader
            title={activeCategory?.name ?? 'Discover'}
            subtitle={activeCategory ? `Browsing ${activeCategory.name}` : undefined}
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

        {state === 'loading' ? (
          <>
            <HomeSectionRowSkeleton />
            <HomeSectionRowSkeleton />
            <HomeSectionRowSkeleton />
          </>
        ) : state === 'error' ? (
          <ErrorState message={error ?? 'Failed to load streams'} retryLabel="Retry" onRetry={() => setReloadKey((k) => k + 1)} />
        ) : sections.length === 0 ? (
          <EmptyState title="Nothing live right now" description="Check back soon — creators go live all the time." />
        ) : (
          sections.map((section) => (
            <HomeSectionRow
              key={section.id}
              title={section.title}
              items={section.items}
              onSelect={(room) => navigate(`/live/${room.id}`)}
            />
          ))
        )}

        {meta.loading && state === 'ready' ? <Skeleton height={8} /> : null}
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
