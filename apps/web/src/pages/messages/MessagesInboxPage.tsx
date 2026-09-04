import { useNavigate } from 'react-router-dom';
import { Avatar, EmptyState, ErrorState, PageHeader, Skeleton } from '@friend-live/ui';
import { conversationsApi } from '../../api/resources';
import { useApi } from '../../lib/useApi';

export function MessagesInboxPage() {
  const navigate = useNavigate();
  const { data, loading, error, refetch } = useApi(() => conversationsApi.list());

  return (
    <div className="fl-page fl-page--md">
      <PageHeader title="Messages" />
      {loading ? (
        <Skeleton height={200} />
      ) : error ? (
        <ErrorState message={error} retryLabel="Retry" onRetry={refetch} />
      ) : !data || data.length === 0 ? (
        <EmptyState title="No conversations" description="Message a creator to start a conversation." />
      ) : (
        <div className="fl-stack">
          {data.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => navigate(`/messages/${c.id}`)}
              className="fl-card"
              style={{
                display: 'flex',
                gap: 'var(--fl-space-3)',
                alignItems: 'center',
                padding: 'var(--fl-space-3)',
                cursor: 'pointer',
                font: 'inherit',
                textAlign: 'left',
                background: 'var(--fl-neutral-0)',
                width: '100%',
              }}
            >
              <Avatar src={c.peer?.avatarUrl ?? null} alt={c.peer?.email ?? 'user'} size={44} />
              <div style={{ flex: 1 }}>
                <strong>{c.peer?.email ?? 'Unknown'}</strong>
                <div className="fl-muted" style={{ fontSize: 'var(--fl-font-sm)' }}>
                  {c.lastMessage?.content ?? 'No messages yet'}
                </div>
              </div>
              {c.unreadCount > 0 ? (
                <span
                  className="fl-badge"
                  style={{ background: 'var(--fl-brand-600)', color: 'var(--fl-neutral-0)' }}
                >
                  {c.unreadCount}
                </span>
              ) : null}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
