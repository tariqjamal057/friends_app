export interface CategoryTabItem {
  slug: string;
  name: string;
  icon?: string | null;
}

export interface CategoryTabsProps {
  categories: CategoryTabItem[];
  activeSlug?: string | null;
  onSelect?: (slug: string) => void;
}

/** Horizontal category button bar (Girls / Couple / Gay / Trans …). */
export function CategoryTabs({ categories, activeSlug, onSelect }: CategoryTabsProps) {
  return (
    <div className="fl-cattabs" role="tablist" aria-label="Categories">
      {categories.map((cat) => (
        <button
          key={cat.slug}
          type="button"
          role="tab"
          aria-selected={activeSlug === cat.slug}
          className={`fl-cattabs__btn${activeSlug === cat.slug ? ' is-active' : ''}`}
          onClick={() => onSelect?.(cat.slug)}
        >
          {cat.icon ? <span className="fl-cattabs__icon">{cat.icon}</span> : null}
          <span>{cat.name}</span>
        </button>
      ))}
    </div>
  );
}
