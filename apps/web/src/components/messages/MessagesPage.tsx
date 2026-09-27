import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { MessageSquare, Search } from 'lucide-react';
import { Button, Modal, useToast } from '@friend-live/ui';
import { useAuth } from '../../auth/AuthContext';
import { usePresence } from '../../lib/presence';
import { conversationsApi, usersApi } from '../../api/resources';
import { ConversationList } from './ConversationList';
import { ConversationPanel } from './ConversationPanel';
import { ConversationThread } from './ConversationThread';
import { useConversation, useConversations } from './hooks';

/**
 * Messages is a single route with three columns. On a desktop the list, the
 * open thread and the detail panel sit side by side; below 900px the thread
 * takes over the viewport and the list is reached with the back button, which
 * is driven by the route rather than by local state.
 */
export function MessagesPage() {
  const { conversationId } = useParams<{ conversationId?: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { statusOf } = usePresence();
  const { toast } = useToast();

  const inbox = useConversations();
  const thread = useConversation(conversationId);
  const [composeOpen, setComposeOpen] = useState(false);

  const active = useMemo(
    () => inbox.conversations.find((c) => c.id === conversationId),
    [inbox.conversations, conversationId],
  );

  // A deep link into a conversation that is not in the loaded page (or was
  // archived) must not leave a permanently empty thread header.
  useEffect(() => {
    if (conversationId && !inbox.loading && !active) {
      navigate('/messages', { replace: true });
    }
  }, [conversationId, inbox.loading, active, navigate]);

  const select = useCallback(
    (id: string) => navigate(`/messages/${id}`),
    [navigate],
  );

  const goBack = useCallback(() => navigate('/messages'), [navigate]);

  const handleArchived = useCallback(() => {
    navigate('/messages');
    inbox.refetch();
  }, [navigate, inbox]);

  const handleBlocked = useCallback(() => {
    inbox.refetch();
  }, [inbox]);

  return (
    <div className="fl-dm">
      <div className="fl-dm__grid" data-thread-open={conversationId ? 'true' : 'false'}>
        <ConversationList
          conversations={inbox.visible}
          loading={inbox.loading}
          error={inbox.error}
          activeId={conversationId}
          myId={user?.id}
          query={inbox.query}
          onQueryChange={inbox.setQuery}
          filter={inbox.filter}
          onFilterChange={inbox.setFilter}
          onSelect={select}
          onRetry={inbox.refetch}
          onCompose={() => setComposeOpen(true)}
        />

        {active && conversationId ? (
          <ConversationThread
            conversation={active}
            myId={user?.id}
            thread={thread}
            onBack={goBack}
            onArchived={handleArchived}
            onBlocked={handleBlocked}
          />
        ) : (
          <div className="fl-dm__placeholder">
            <MessageSquare size={30} strokeWidth={1.6} aria-hidden="true" />
            <p className="fl-dm__placeholder-title">Select a conversation</p>
            <p className="fl-hint">Your messages stay private to you and the people you chat with.</p>
          </div>
        )}

        {active && conversationId ? (
          <ConversationPanel
            conversation={active}
            presence={active.peer?.id ? statusOf(active.peer.id) : 'offline'}
            onArchive={handleArchived}
            onReportPeer={() => toast('Use the flag on any message to report it.', 'info')}
            onBlockPeer={() => toast('Use the options menu to block.', 'info')}
          />
        ) : null}
      </div>

      <StartConversationDialog
        open={composeOpen}
        onClose={() => setComposeOpen(false)}
        onToast={(message, variant) => toast(message, variant)}
      />
    </div>
  );
}

function StartConversationDialog({
  open,
  onClose,
  onToast,
}: {
  open: boolean;
  onClose: () => void;
  onToast: (message: string, variant: 'info' | 'success' | 'error') => void;
}) {
  const [handle, setHandle] = useState('');
  const [busy, setBusy] = useState(false);
  const navigate = useNavigate();

  async function start() {
    const clean = handle.trim().replace(/^@/, '');
    if (!clean) return;
    setBusy(true);
    try {
      // Resolving the handle to a user is the only way to open a thread, since
      // the open endpoint is keyed by creator id rather than handle.
      const profile = await usersApi.creatorByHandle(clean);
      const conversation = await conversationsApi.open(profile.userId);
      onClose();
      setHandle('');
      navigate(`/messages/${conversation.id}`);
    } catch (e) {
      onToast(e instanceof Error ? e.message : 'Could not find that creator', 'error');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal open={open} onClose={onClose} title="Start a conversation">
      <div className="fl-stack">
        <p className="fl-hint">Enter a creator&apos;s handle to open a private chat.</p>
        <div className="fl-dm-search">
          <Search size={15} strokeWidth={2} aria-hidden="true" className="fl-dm-search__icon" />
          <input
            className="fl-dm-search__input"
            value={handle}
            placeholder="@handle"
            aria-label="Creator handle"
            onChange={(e) => setHandle(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') void start();
            }}
          />
        </div>
        <div className="fl-row" style={{ justifyContent: 'flex-end', gap: 'var(--fl-space-2)' }}>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={() => void start()} loading={busy} disabled={!handle.trim()}>
            Open chat
          </Button>
        </div>
      </div>
    </Modal>
  );
}
