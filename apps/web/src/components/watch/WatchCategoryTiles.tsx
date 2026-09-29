import { Compass } from 'lucide-react';
import type { CategoryGroup } from '../../api/resources';

export interface WatchCategoryTilesProps {
  groups: CategoryGroup[];
  loading?: boolean;
  onSelect: (slug: string) => void;
}

/**
 * The feed's `items` mixes live, paused and ended rooms and is capped at the
 * requested page size, so the raw length would read as a live count and be
 * wrong twice. Count only live rooms, and mark a truncated group with a "+"
 * rather than pretending the page size is the total.
 */
function liveLabel(group: CategoryGroup): string {
  const live = group.items.filter((room) => room.status === 'live').length;
  if (live === 0) return 'Nothing live';
  return group.nextCursor ? `${live}+ live` : `${live} live`;
}

/**
 * Category browse tiles. The first one is filled with the brand gradient to
 * give the row an anchor; the rest stay on the themed surface so the row
 * reads as a set rather than a banner.
 */
export function WatchCategoryTiles({ groups, loading, onSelect }: WatchCategoryTilesProps) {
  if (loading && groups.length === 0) {
    return (
      <section aria-label="Browse by category">
        <div className="fl-watch__categories" aria-hidden="true">
          {Array.from({ length: 6 }, (_, i) => (
            <span key={i} className="fl-watch__category" />
          ))}
        </div>
      </section>
    );
  }

  if (groups.length === 0) return null;

  return (
    <section aria-label="Browse by category">
      <div className="fl-watch__section-head">
        <h2 className="fl-watch__section-title">Browse by category</h2>
      </div>
      <div className="fl-watch__categories">
        {groups.map((group, index) => {
          const lead = index === 0;
          return (
            <button
              key={group.category.id}
              type="button"
              className={`fl-watch__category${lead ? ' fl-watch__category--lead' : ''}`}
              onClick={() => onSelect(group.category.slug)}
            >
              <span aria-hidden="true" style={{ fontSize: 18, lineHeight: 1 }}>
                {group.category.icon || (lead ? <Compass size={18} strokeWidth={2} /> : '🎧')}
              </span>
              <p className="fl-watch__category-name">{group.category.name}</p>
              <p className="fl-watch__category-count">{liveLabel(group)}</p>
            </button>
          );
        })}
      </div>
    </section>
  );
}
