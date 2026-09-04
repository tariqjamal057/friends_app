import type { CreatorStatus } from '@friend-live/contracts';
import { Avatar } from './Avatar';
import { Badge } from './Badge';
import { CreatorStatusBadge } from './CreatorStatusBadge';

export interface RankedEntry {
  id: string;
  title: string;
  subtitle: string;
  avatarUrl?: string | null;
  status?: CreatorStatus;
  badge?: string;
  score?: number;
  roomId?: string | null;
}

export interface FilterState {
  sort: 'viewers' | 'newest' | 'price_low' | 'price_high';
  categorySlug?: string;
  language?: string;
  maxPriceTokens?: number;
}

export interface RankedCardProps {
  entry: RankedEntry;
  rank: number;
  onClick?: (entry: RankedEntry) => void;
}

export function RankedCard({ entry, rank, onClick }: RankedCardProps) {
  return (
    <button type="button" className="fl-ranked-card" onClick={() => onClick?.(entry)}>
      <span
        className={`fl-ranked-card__rank fl-num${rank <= 3 ? ' fl-ranked-card__rank--top' : ''}`}
        aria-label={`Rank ${rank}`}
      >
        {String(rank).padStart(2, '0')}
      </span>
      <Avatar src={entry.avatarUrl ?? undefined} alt={entry.title} size={44} />
      <div className="fl-ranked-card__meta">
        <span className="fl-ranked-card__title">{entry.title}</span>
        <span className="fl-ranked-card__sub">{entry.subtitle}</span>
      </div>
      <div className="fl-ranked-card__side">
        {entry.status ? <CreatorStatusBadge status={entry.status} compact /> : null}
        {entry.badge ? <Badge variant="neutral">{entry.badge}</Badge> : null}
      </div>
    </button>
  );
}
