import { useEffect, useState } from 'react';
import type { DiscoveryFilters } from '../api/resources';

export interface ActiveDiscoverFilters {
  category?: string;
  subcategory?: string;
  sort: string;
  language?: string;
  maxPrice?: number;
  live: boolean;
}

export const DEFAULT_DISCOVER_FILTERS: ActiveDiscoverFilters = {
  sort: 'trending',
  live: false,
};

interface FilterSidebarProps {
  meta: DiscoveryFilters | null;
  active: ActiveDiscoverFilters;
  onChange: (next: ActiveDiscoverFilters) => void;
}

function hasActive(f: ActiveDiscoverFilters): boolean {
  return Boolean(
    f.category ||
      f.subcategory ||
      f.language ||
      f.maxPrice !== undefined ||
      f.live ||
      (f.sort && f.sort !== DEFAULT_DISCOVER_FILTERS.sort),
  );
}

export function FilterSidebar({ meta, active, onChange }: FilterSidebarProps) {
  const [expanded, setExpanded] = useState<string | null>(active.category ?? null);

  // Keep the open section in sync when filters change from outside (URL, clear-all).
  useEffect(() => {
    setExpanded(active.category ?? null);
  }, [active.category]);

  const toggleCategory = (slug: string) => {
    if (active.category === slug) {
      onChange({ ...active, category: undefined, subcategory: undefined });
      return;
    }
    setExpanded(slug);
    onChange({ ...active, category: slug, subcategory: undefined });
  };

  const pickSubcategory = (catSlug: string, subSlug: string) => {
    if (active.subcategory === subSlug) {
      onChange({ ...active, subcategory: undefined });
      return;
    }
    onChange({ ...active, category: catSlug, subcategory: subSlug });
  };

  return (
    <div className="fl-sidebar">
      <div className="fl-sidebar__head">
        <span className="fl-sidebar__title">Filters</span>
        {hasActive(active) ? (
          <button
            type="button"
            className="fl-sidebar__clear"
            onClick={() => onChange({ ...DEFAULT_DISCOVER_FILTERS })}
          >
            Clear all
          </button>
        ) : null}
      </div>

      <section className="fl-sidebar__section">
        <h3 className="fl-sidebar__label">Sort by</h3>
        {(meta?.sorts ?? []).map((s) => (
          <button
            key={s.value}
            type="button"
            className={`fl-filter-opt${active.sort === s.value ? ' is-active' : ''}`}
            onClick={() => onChange({ ...active, sort: s.value })}
          >
            {s.label}
          </button>
        ))}
      </section>

      <section className="fl-sidebar__section">
        <h3 className="fl-sidebar__label">Availability</h3>
        <button
          type="button"
          role="switch"
          aria-checked={active.live}
          className={`fl-filter-opt${active.live ? ' is-active' : ''}`}
          onClick={() => onChange({ ...active, live: !active.live })}
        >
          <span className={`fl-switch${active.live ? ' is-on' : ''}`} aria-hidden="true" />
          Live now only
        </button>
      </section>

      {meta && meta.languages.length > 0 ? (
        <section className="fl-sidebar__section">
          <h3 className="fl-sidebar__label">Language</h3>
          {meta.languages.map((lang) => (
            <button
              key={lang}
              type="button"
              className={`fl-filter-opt${active.language === lang ? ' is-active' : ''}`}
              onClick={() =>
                onChange({ ...active, language: active.language === lang ? undefined : lang })
              }
            >
              {lang}
            </button>
          ))}
        </section>
      ) : null}

      {meta ? (
        <section className="fl-sidebar__section">
          <h3 className="fl-sidebar__label">Max price</h3>
          <div className="fl-price">
            <input
              type="range"
              className="fl-price__range"
              min={meta.priceRange.min}
              max={meta.priceRange.max}
              step={10}
              value={active.maxPrice ?? meta.priceRange.max}
              onChange={(e) =>
                onChange({
                  ...active,
                  maxPrice:
                    Number(e.target.value) >= meta.priceRange.max ? undefined : Number(e.target.value),
                })
              }
              aria-label="Maximum token price"
            />
            <span className="fl-price__value fl-num">
              {active.maxPrice !== undefined
                ? `≤ ${active.maxPrice} tokens`
                : `${meta.priceRange.min}–${meta.priceRange.max} tokens`}
            </span>
          </div>
        </section>
      ) : null}

      <section className="fl-sidebar__section">
        <h3 className="fl-sidebar__label">Categories</h3>
        <button
          type="button"
          className={`fl-filter-opt${!active.category && !active.subcategory ? ' is-active' : ''}`}
          onClick={() => onChange({ ...active, category: undefined, subcategory: undefined })}
        >
          All categories
        </button>
        {(meta?.categories ?? []).map((cat) => {
          const isOpen = expanded === cat.slug;
          const isActiveCat = active.category === cat.slug;
          return (
            <div key={cat.slug} className="fl-cat-group">
              <button
                type="button"
                aria-expanded={isOpen}
                className={`fl-cat${isActiveCat ? ' is-active' : ''}${isOpen ? ' is-open' : ''}`}
                onClick={() => toggleCategory(cat.slug)}
              >
                <span className="fl-cat__name">
                  {cat.icon ? `${cat.icon} ` : ''}
                  {cat.name}
                </span>
                <span className="fl-cat__chevron" aria-hidden="true">
                  ▾
                </span>
              </button>
              {isOpen && cat.subcategories.length > 0 ? (
                <div className="fl-subcats">
                  {cat.subcategories.map((sub) => (
                    <button
                      key={sub.slug}
                      type="button"
                      className={`fl-subcat${active.subcategory === sub.slug ? ' is-active' : ''}`}
                      onClick={() => pickSubcategory(cat.slug, sub.slug)}
                    >
                      {sub.name}
                    </button>
                  ))}
                </div>
              ) : null}
            </div>
          );
        })}
      </section>
    </div>
  );
}
