import { useEffect, useState } from 'react';
import type { DiscoveryFilters } from '../api/resources';

export interface ActiveDiscoverFilters {
  category?: string;
  subcategory?: string;
  sort: string;
  language?: string;
  maxPrice?: number;
  live: boolean;
  country?: string;
  ageGroup?: string;
  ethnicity?: string;
  bodyType?: string;
  hairColor?: string;
  privateShows?: boolean;
  popular?: boolean;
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

interface FacetOption {
  value: string;
  label: string;
  count: number;
}

function FacetGroup({
  label,
  options,
  activeValue,
  onPick,
}: {
  label: string;
  options: FacetOption[];
  activeValue?: string;
  onPick: (value: string) => void;
}) {
  if (options.length === 0) return null;
  return (
    <div className="fl-cat-group">
      <button
        type="button"
        className={`fl-cat${activeValue ? ' is-active' : ''}`}
        aria-expanded="true"
      >
        <span className="fl-cat__name">{label}</span>
      </button>
      <div className="fl-subcats">
        {options.map((o) => (
          <button
            key={o.value}
            type="button"
            className={`fl-subcat${activeValue === o.value ? ' is-active' : ''}`}
            onClick={() => onPick(o.value)}
          >
            <span className="fl-subcat__name">{o.label}</span>
            <span className="fl-subcat__count">{o.count}</span>
          </button>
        ))}
      </div>
    </div>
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

  const pickFacet = (key: 'country' | 'ageGroup' | 'ethnicity' | 'bodyType' | 'hairColor', value: string) => {
    onChange({ ...active, [key]: active[key] === value ? undefined : value });
  };

  const specials = meta?.specials;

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

      {specials ? (
        <section className="fl-sidebar__section">
          <h3 className="fl-sidebar__label">Specials</h3>
          <FacetGroup
            label="Specials (Country)"
            options={specials.country}
            activeValue={active.country}
            onPick={(v) => pickFacet('country', v)}
          />
          <FacetGroup
            label="Age"
            options={specials.ageGroup}
            activeValue={active.ageGroup}
            onPick={(v) => pickFacet('ageGroup', v)}
          />
          <FacetGroup
            label="Ethnicity"
            options={specials.ethnicity}
            activeValue={active.ethnicity}
            onPick={(v) => pickFacet('ethnicity', v)}
          />
          <FacetGroup
            label="Body Type"
            options={specials.bodyType}
            activeValue={active.bodyType}
            onPick={(v) => pickFacet('bodyType', v)}
          />
          <FacetGroup
            label="Hair"
            options={specials.hairColor}
            activeValue={active.hairColor}
            onPick={(v) => pickFacet('hairColor', v)}
          />
          <button
            type="button"
            role="switch"
            aria-checked={active.privateShows}
            className={`fl-filter-opt${active.privateShows ? ' is-active' : ''}`}
            onClick={() => onChange({ ...active, privateShows: !active.privateShows })}
          >
            <span className={`fl-switch${active.privateShows ? ' is-on' : ''}`} aria-hidden="true" />
            Private Shows{specials.privateShows.count ? ` · ${specials.privateShows.count}` : ''}
          </button>
          <button
            type="button"
            className={`fl-filter-opt${active.popular ? ' is-active' : ''}`}
            onClick={() => onChange({ ...active, popular: !active.popular })}
          >
            Popular{specials.popular.count ? ` · ${specials.popular.count}` : ''}
          </button>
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
