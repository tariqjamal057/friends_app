import { Button, Skeleton, SliderRow } from '@friend-live/ui';
import type { Room } from '@friend-live/contracts';
import { LiveRoomCard } from './LiveRoomCard';

interface HomeSectionRowProps {
  title: string;
  items: Room[];
  loading?: boolean;
  onSelect: (room: Room) => void;
}

/** Common section renderer used for every dynamic homepage section. */
export function HomeSectionRow({ title, items, loading, onSelect }: HomeSectionRowProps) {
  return (
    <section className="fl-section">
      <div className="fl-section__head">
        <h2 className="fl-eyebrow">{title}</h2>
      </div>
      {loading ? (
        <Skeleton height={200} />
      ) : items.length > 0 ? (
        <SliderRow ariaLabel={`${title} streams`}>
          {items.map((room) => (
            <LiveRoomCard key={room.id} room={room} compact onClick={() => onSelect(room)} />
          ))}
        </SliderRow>
      ) : (
        <p className="fl-muted" style={{ margin: 0 }}>Nothing here yet.</p>
      )}
    </section>
  );
}

export function HomeSectionRowSkeleton() {
  return (
    <section className="fl-section">
      <Skeleton height={24} width={180} />
      <Skeleton height={200} />
    </section>
  );
}

export function HomeSectionLoadMore({ loading, onClick }: { loading: boolean; onClick: () => void }) {
  return (
    <div className="fl-section__more">
      <Button variant="ghost" size="sm" loading={loading} onClick={onClick}>
        Load more
      </Button>
    </div>
  );
}
