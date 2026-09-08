import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Button, CategoryTabs, EmptyState, ErrorState, Modal, PageHeader, Skeleton, SliderRow } from '@friend-live/ui';
import { LiveRoomCard } from '../components/LiveRoomCard';
import { FilterSidebar, DEFAULT_DISCOVER_FILTERS } from '../components/FilterSidebar';
import type { ActiveDiscoverFilters } from '../components/FilterSidebar';
import { categoryFeedApi, discoverApi, discoveryApi, type CategoryGroup } from '../api/resources';
import type { UpcomingStream } from '../api/resources';
import type { Room } from '@friend-live/contracts';
import { useApi } from '../lib/useApi';
import { useStreamEvents } from '../lib/useStreamEvents';

const SECTION_TAKE = 12; // 2 rows x 6 columns on desktop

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

function isFiltered(f: ActiveDiscoverFilters): boolean {
  return Boolean(
    f.category ||
      f.subcategory ||
      f.language ||
      f.maxPrice !== undefined ||
      f.live ||
      f.country ||
      f.ageGroup ||
      f.ethnicity ||
      f.bodyType ||
      f.hairColor ||
      f.privateShows ||
      f.popular ||
      (f.sort && f.sort !== DEFAULT_DISCOVER_FILTERS.sort),
  );
}

function discoverParams(active: ActiveDiscoverFilters) {
  return {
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
  };
}

interface SectionState {
  items: Room[];
  nextCursor: string | null;
  loadingMore: boolean;
}

const EMPTY_SECTION: SectionState = { items: [], nextCursor: null, loadingMore: false };

export function DiscoverPage() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const [drawerOpen, setDrawerOpen] = useState(false);

  const active = useMemo(() => paramsToFilters(params), [params]);
  const filtered = isFiltered(active);
  const meta = useApi(() => discoveryApi.filters(), []);
  const feed = useApi(
    () => (filtered ? discoverApi.feed(discoverParams(active)) : Promise.resolve(null)),
    [filtered, active.category, active.subcategory, active.sort, active.language, active.maxPrice, active.live, active.country, active.ageGroup, active.ethnicity, active.bodyType, active.hairColor, active.privateShows, active.popular],
  );

  // --- Category-wise feed: 2 rows per category, then the next category ---
  const [groups, setGroups] = useState<CategoryGroup[]>([]);
  const [groupsState, setGroupsState] = useState<'loading' | 'error' | 'ready'>('loading');
  const [groupsError, setGroupsError] = useState<string | null>(null);
  const [cursors, setCursors] = useState<Record<string, string | null>>({});
  const [loadingMore, setLoadingMore] = useState<Record<string, boolean>>({});
  const [reloadKey, setReloadKey] = useState(0);
  const sectionRefs = useRef<Record<string, HTMLElement | null>>({});

  useEffect(() => {
    if (filtered) return;
    let cancelled = false;
    setGroupsState('loading');
    categoryFeedApi
      .all(SECTION_TAKE)
      .then((res) => {
        if (cancelled) return;
        setGroups(res.groups);
        setCursors(Object.fromEntries(res.groups.map((g) => [g.category.slug, g.nextCursor])));
        setGroupsState('ready');
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setGroupsError(err instanceof Error ? err.message : 'Failed to load streams');
        setGroupsState('error');
      });
    return () => {
      cancelled = true;
    };
  }, [filtered, reloadKey]);

  const loadMoreCategory = async (slug: string) => {
    const cursor = cursors[slug];
    if (!cursor || loadingMore[slug]) return;
    setLoadingMore((s) => ({ ...s, [slug]: true }));
    try {
      const res = await categoryFeedApi.page(slug, cursor, SECTION_TAKE);
      const page = res.groups[0];
      if (page) {
        setGroups((gs) => gs.map((g) => (g.category.slug === slug ? { ...g, items: [...g.items, ...page.items] } : g)));
        setCursors((c) => ({ ...c, [slug]: page.nextCursor }));
      }
    } catch {
      // keep current items; the Load more button remains for retry
    } finally {
      setLoadingMore((s) => ({ ...s, [slug]: false }));
    }
  };

  // Real-time discovery: a creator going live re-runs the visible sections
  // (ordering/section placement come from the server); a stream ending flips
  // its card to the ended state in place without dropping it.
  useStreamEvents({
    onStarted: () => {
      if (filtered) feed.refetch();
      else setReloadKey((k) => k + 1);
    },
    onEnded: (roomId) => {
      const mark = (r: Room): Room => (r.id === roomId ? { ...r, status: 'ended' } : r);
      setGroups((gs) => gs.map((g) => ({ ...g, items: g.items.map(mark) })));
      setRelated((s) => ({ ...s, items: s.items.map(mark) }));
      setSuggestions((s) => ({ ...s, items: s.items.map(mark) }));
      feed.setData((prev) => (prev ? { ...prev, items: prev.items.map(mark) } : prev));
    },
  });

  // --- Related videos & Suggestion videos ---
  const [related, setRelated] = useState<SectionState>(EMPTY_SECTION);
  const [suggestions, setSuggestions] = useState<SectionState>(EMPTY_SECTION);
  const [sectionsState, setSectionsState] = useState<'loading' | 'ready'>('loading');

  useEffect(() => {
    let cancelled = false;
    setSectionsState('loading');
    Promise.all([discoveryApi.recommendations(), discoveryApi.trending()])
      .then(([rec, trend]) => {
        if (cancelled) return;
        setRelated({ ...EMPTY_SECTION, items: rec.items.slice(0, SECTION_TAKE) });
        setSuggestions({ ...EMPTY_SECTION, items: trend.items.slice(0, SECTION_TAKE) });
        setSectionsState('ready');
      })
      .catch(() => {
        if (!cancelled) setSectionsState('ready');
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const loadMoreSection = async (which: 'related' | 'suggestions') => {
    const state = which === 'related' ? related : suggestions;
    const set = which === 'related' ? setRelated : setSuggestions;
    const extra = which === 'related' ? {} : { sort: 'newest' };
    if (state.loadingMore) return;
    set({ ...state, loadingMore: true });
    try {
      let cursor = state.nextCursor;
      const seen = new Set(state.items.map((r) => r.id));
      const fresh: Room[] = [];
      // Page through the public feed cursor until enough fresh cards are
      // collected (recommendations/trending have no cursor of their own).
      for (let attempt = 0; attempt < 5; attempt += 1) {
        const res = await discoverApi.feed({ ...extra, cursor: cursor ?? undefined });
        for (const r of res.items) {
          if (!seen.has(r.id)) {
            seen.add(r.id);
            fresh.push(r);
          }
        }
        cursor = res.nextCursor;
        if (fresh.length >= SECTION_TAKE || !cursor) break;
      }
      set({ items: [...state.items, ...fresh], nextCursor: cursor, loadingMore: false });
    } catch {
      set({ ...state, loadingMore: false });
    }
  };

  const applyFilters = (next: ActiveDiscoverFilters) => {
    setParams(filtersToParams(next), { replace: false });
  };

  const selectCategory = (slug: string) => {
    // If the category has a section on the page, glide to it; otherwise fall
    // back to the filtered category view (e.g. no streams in that section).
    if (!filtered && sectionRefs.current[slug]) {
      sectionRefs.current[slug]?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      return;
    }
    applyFilters({ ...active, category: slug, subcategory: undefined });
  };

  const metaCategories = meta.data?.categories ?? [];
  const activeCategory = metaCategories.find((c) => c.slug === active.category);
  const activeSub = activeCategory?.subcategories.find((s) => s.slug === active.subcategory);
  const heading = activeSub?.name ?? activeCategory?.name ?? (active.live ? 'Live now' : 'All streams');
  const upcoming: UpcomingStream[] = filtered ? feed.data?.upcoming ?? [] : [];
  const tabCategories = metaCategories.map((c) => ({ slug: c.slug, name: c.name, icon: c.icon }));

  const sidebar = <FilterSidebar meta={meta.data} active={active} onChange={applyFilters} />;

  return (
    <div className="fl-page fl-discover">
      <div className="fl-discover__aside">{sidebar}</div>

      <main className="fl-discover__main">
        {tabCategories.length > 0 ? (
          <div className="fl-cattabs-wrap">
            <CategoryTabs categories={tabCategories} activeSlug={filtered ? active.category ?? null : null} onSelect={selectCategory} />
          </div>
        ) : null}

        <div className="fl-toolbar">
          <PageHeader
            title={filtered ? (activeSub ? `${activeSub.name}` : heading === 'All streams' ? 'Discover' : heading) : 'Discover'}
            subtitle={
              filtered && activeCategory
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

        {filtered ? (
          <>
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
          </>
        ) : groupsState === 'loading' ? (
          <div className="fl-grid">
            {Array.from({ length: 6 }).map((_, i) => (
              <Skeleton key={i} height={200} />
            ))}
          </div>
        ) : groupsState === 'error' ? (
          <ErrorState
            message={groupsError ?? 'Failed to load streams'}
            retryLabel="Retry"
            onRetry={() => setReloadKey((k) => k + 1)}
          />
        ) : groups.length === 0 ? (
          <EmptyState title="Nothing live right now" description="Check back soon — creators go live all the time." />
        ) : (
          <>
            {groups.map((group) => (
              <section
                key={group.category.slug}
                className="fl-section"
                ref={(el) => {
                  sectionRefs.current[group.category.slug] = el;
                }}
              >
                <div className="fl-section__head">
                  <h2 className="fl-eyebrow">
                    {group.category.icon ? `${group.category.icon} ` : ''}
                    {group.category.name}
                  </h2>
                </div>
                <SliderRow ariaLabel={`${group.category.name} streams`}>
                  {group.items.map((room) => (
                    <LiveRoomCard key={room.id} room={room} compact onClick={() => navigate(`/live/${room.id}`)} />
                  ))}
                </SliderRow>
                {cursors[group.category.slug] ? (
                  <div className="fl-section__more">
                    <Button
                      variant="ghost"
                      size="sm"
                      loading={loadingMore[group.category.slug] ?? false}
                      onClick={() => loadMoreCategory(group.category.slug)}
                    >
                      Load more {group.category.name}
                    </Button>
                  </div>
                ) : null}
              </section>
            ))}

            {sectionsState === 'loading' ? (
              <>
                <Skeleton height={220} />
                <Skeleton height={220} />
              </>
            ) : (
              <>
                <section className="fl-section">
                  <h2 className="fl-eyebrow">Related videos</h2>
                  {related.items.length > 0 ? (
                    <SliderRow ariaLabel="Related videos">
                      {related.items.map((room) => (
                        <LiveRoomCard key={room.id} room={room} compact onClick={() => navigate(`/live/${room.id}`)} />
                      ))}
                    </SliderRow>
                  ) : (
                    <p className="fl-muted">No recommendations yet.</p>
                  )}
                  {related.items.length > 0 ? (
                    <div className="fl-section__more">
                      <Button variant="ghost" size="sm" loading={related.loadingMore} onClick={() => loadMoreSection('related')}>
                        Load more
                      </Button>
                    </div>
                  ) : null}
                </section>

                <section className="fl-section">
                  <h2 className="fl-eyebrow">Suggestion videos</h2>
                  {suggestions.items.length > 0 ? (
                    <SliderRow ariaLabel="Suggestion videos">
                      {suggestions.items.map((room) => (
                        <LiveRoomCard key={room.id} room={room} compact onClick={() => navigate(`/live/${room.id}`)} />
                      ))}
                    </SliderRow>
                  ) : (
                    <p className="fl-muted">No suggestions yet.</p>
                  )}
                  {suggestions.items.length > 0 ? (
                    <div className="fl-section__more">
                      <Button
                        variant="ghost"
                        size="sm"
                        loading={suggestions.loadingMore}
                        onClick={() => loadMoreSection('suggestions')}
                      >
                        Load more
                      </Button>
                    </div>
                  ) : null}
                </section>
              </>
            )}
          </>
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
