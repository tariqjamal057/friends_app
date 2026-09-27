import { useEffect } from 'react';
import { Search, SquarePen } from 'lucide-react';
import type { ConversationSummary, CreatorStatus } from '@friend-live/contracts';
import { usePresence } from '../../lib/presence';
import { resolveMediaUrl } from '../../api/resources';
import { displayName, messagePreview, relativeTime } from './format';
import type { InboxFilter } from './hooks';

export interface ConversationListProps {
  /** Already filtered by the caller's search + chip state. */
  conversations: ConversationSummary[];
  loading: boolean;
  error: string | null;
  activeId: string | undefined;
  myId: string | undefined;
  query: string;
  onQueryChange: (value: string) => void;
  filter: InboxFilter;
  onFilterChange: (filter: InboxFilter) => void;
  onSelect: (id: string) => void;
  onRetry: () => void;
  onCompose: () => void;
}

const FILTERS: { id: InboxFilter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'unread', label: 'Unread' },
  { id: 'creators', label: 'Creators' },
];

function SkeletonRows() {
  return (
    <div className="fl-dm-list__skeletons" aria-hidden="true">
      {[0, 1, 2, 3, 4].map((i) => (
        <div className="fl-dm-row-skeleton" key={i}>
          <span className="fl-dm-skel fl-dm-skel--avatar" />
          <span className="fl-dm-row-skeleton__lines">
            <span className="fl-dm-skel fl-dm-skel--line" />
            <span className="fl-dm-skel fl-dm-skel--line fl-dm-skel--short" />
          </span>
        </div>
      ))}
    </div>
  );
}

export function ConversationList({
  conversations,
  loading,
  error,
  activeId,
  myId,
  query,
  onQueryChange,
  filter,
  onFilterChange,
  onSelect,
  onRetry,
  onCompose,
}: ConversationListProps) {
  const { subscribe, statusOf } = usePresence();

  // Presence is fetched per creator over the socket, so the peer ids on
  // screen are subscribed whenever the visible set changes.
  const peerKey = conversations.map((c) => c.peer?.id ?? '').join(',');
  useEffect(() => {
    const ids = peerKey.split(',').filter(Boolean);
    if (ids.length) subscribe(ids);
  }, [peerKey, subscribe]);

  const filtering = Boolean(query.trim()) || filter !== 'all';

  return (
    <aside className="fl-dm-list" aria-label="Conversations">
      <div className="fl-dm-list__head">
        <div className="fl-dm-list__title-row">
          <h1 className="fl-dm-list__title">Messages</h1>
          <button
            type="button"
            className="fl-dm-list__new"
            aria-label="Start a new conversation"
            onClick={onCompose}
          >
            <SquarePen size={16} strokeWidth={2} aria-hidden="true" />
          </button>
        </div>

        <div className="fl-dm-search">
          <Search size={15} strokeWidth={2} aria-hidden="true" className="fl-dm-search__icon" />
          <input
            className="fl-dm-search__input"
            type="search"
            value={query}
            placeholder="Search conversations"
            aria-label="Search conversations"
            onChange={(e) => onQueryChange(e.target.value)}
          />
        </div>

        <div className="fl-dm-chips" role="tablist" aria-label="Filter conversations">
          {FILTERS.map((f) => (
            <button
              key={f.id}
              type="button"
              role="tab"
              aria-selected={filter === f.id}
              className={`fl-dm-chip${filter === f.id ? ' fl-dm-chip--on' : ''}`}
              onClick={() => onFilterChange(f.id)}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      <div className="fl-dm-list__scroll">
        {loading ? (
          <SkeletonRows />
        ) : error ? (
          <div className="fl-dm-list__state">
            <p className="fl-hint">{error}</p>
            <button type="button" className="fl-dm-chip fl-dm-chip--on" onClick={onRetry}>
              Try again
            </button>
          </div>
        ) : conversations.length === 0 ? (
          <div className="fl-dm-list__state">
            <p className="fl-dm-list__state-title">
              {filtering ? 'Nothing matches' : 'No conversations yet'}
            </p>
            <p className="fl-hint">
              {filtering ? 'Try a different search or filter.' : "Open a creator's profile and say hello."}
            </p>
          </div>
        ) : (
          conversations.map((c) => (
            <ConversationRow
              key={c.id}
              conversation={c}
              active={c.id === activeId}
              myId={myId}
              presence={c.peer?.id ? statusOf(c.peer.id) : 'offline'}
              onSelect={onSelect}
            />
          ))
        )}
      </div>
    </aside>
  );
}

export interface ConversationRowProps {
  conversation: ConversationSummary;
  active: boolean;
  myId: string | undefined;
  presence: CreatorStatus;
  onSelect: (id: string) => void;
}

export function ConversationRow({ conversation, active, myId, presence, onSelect }: ConversationRowProps) {
  const peer = conversation.peer;
  const name = displayName(peer);
  const unread = conversation.unreadCount > 0;
  const status = presence ?? 'offline';

  return (
    <button
      type="button"
      className={`fl-dm-list__item${active ? ' fl-dm-list__item--active' : ''}${unread ? ' fl-dm-list__item--unread' : ''}`}
      onClick={() => onSelect(conversation.id)}
      aria-current={active ? 'true' : undefined}
    >
      <span className="fl-dm-list__avatar">
        {peer?.avatarUrl ? (
          <img src={resolveMediaUrl(peer.avatarUrl)} alt="" />
        ) : (
          <span className="fl-dm-list__avatar-fallback" aria-hidden="true">
            {name.charAt(0).toUpperCase()}
          </span>
        )}
        {status !== 'offline' ? (
          <span
            className={`fl-dm-presence${status === 'live' ? ' fl-dm-presence--live' : ''}`}
            title={status === 'live' ? 'Live now' : 'Online'}
          />
        ) : null}
      </span>

      <span className="fl-dm-list__body">
        <span className="fl-dm-list__line">
          <span className="fl-dm-list__name">{name}</span>
          <span className="fl-dm-list__time">{relativeTime(conversation.lastMessageAt)}</span>
        </span>
        <span className="fl-dm-list__line">
          <span className="fl-dm-list__preview">{messagePreview(conversation.lastMessage, myId)}</span>
          {unread ? (
            <span className="fl-dm-list__badge" aria-label={`${conversation.unreadCount} unread`}>
              {conversation.unreadCount > 99 ? '99+' : conversation.unreadCount}
            </span>
          ) : null}
        </span>
      </span>
    </button>
  );
}
