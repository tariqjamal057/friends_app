import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ConversationSummary, GiftHistory, Message, SharedMediaItem } from '@friend-live/contracts';
import { conversationsApi } from '../../api/resources';
import { useApi } from '../../lib/useApi';
import { useSocket } from '../../lib/useSocket';
import { useAuth } from '../../auth/AuthContext';

export type InboxFilter = 'all' | 'unread' | 'creators';

/**
 * The conversation list. Subscribes to `dm:message` once for the whole page
 * so a message arriving in a conversation you are not viewing still moves that
 * row to the top and bumps its preview.
 */
export function useConversations() {
  const socket = useSocket();
  const { user } = useAuth();
  const { data, setData, loading, error, refetch } = useApi<ConversationSummary[]>(
    () => conversationsApi.list(),
    [],
  );
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<InboxFilter>('all');

  const myId = user?.id;

  useEffect(() => {
    const handler = ({ conversationId, message }: { conversationId: string; message: Message }) => {
      setData((prev) =>
        prev
          ? prev
              .map((c) =>
                c.id === conversationId
                  ? {
                      ...c,
                      lastMessage: message,
                      lastMessageAt: message.createdAt,
                      unreadCount: message.senderId === myId ? c.unreadCount : c.unreadCount + 1,
                    }
                  : c,
              )
              .sort((a, b) => new Date(b.lastMessageAt ?? 0).getTime() - new Date(a.lastMessageAt ?? 0).getTime())
          : prev,
      );
    };
    socket.on('dm:message', handler);
    return () => {
      socket.off('dm:message', handler);
    };
  }, [socket, setData, myId]);

  /** Client-side filter: the list is one page, so filtering beats a round trip. */
  const visible = useMemo(() => {
    const items = data ?? [];
    const needle = query.trim().toLowerCase();
    return items.filter((c) => {
      if (filter === 'unread' && c.unreadCount === 0) return false;
      if (filter === 'creators' && c.peer?.role !== 'creator') return false;
      if (!needle) return true;
      const haystack = [c.peer?.displayName, c.peer?.email, c.peer?.handle, c.lastMessage?.content]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return haystack.includes(needle);
    });
  }, [data, query, filter]);

  const unreadTotal = useMemo(
    () => (data ?? []).reduce((sum, c) => sum + c.unreadCount, 0),
    [data],
  );

  return {
    conversations: data ?? [],
    visible,
    loading,
    error,
    refetch,
    query,
    setQuery,
    filter,
    setFilter,
    unreadTotal,
  };
}

export interface PendingMessage {
  /** Client-side id; replaced by the server id once the send resolves. */
  key: string;
  content: string;
  kind: 'text' | 'image';
  createdAt: string;
  status: 'sending' | 'failed';
  /** Attachment kept so a failed image can be retried without re-picking it. */
  attachmentUrl?: string;
}

export interface UseConversationResult {
  messages: Message[];
  loading: boolean;
  loadingOlder: boolean;
  error: string | null;
  hasOlder: boolean;
  unreadAnchorId: string | null;
  pending: PendingMessage[];
  send: (content: string, attachment?: { url: string; mime?: string; size?: number }) => Promise<void>;
  retry: (key: string) => void;
  discard: (key: string) => void;
  loadOlder: () => Promise<void>;
  clearUnreadAnchor: () => void;
}

/**
 * One thread: history, realtime delivery, and optimistic sending.
 *
 * Sends render immediately and are reconciled two ways — the HTTP response
 * swaps in the persisted message, and the `dm:message` echo is de-duplicated
 * by id so an optimistic row is never shown twice.
 */
export function useConversation(conversationId: string | undefined): UseConversationResult {
  const socket = useSocket();

  const [messages, setMessages] = useState<Message[]>([]);
  const [pending, setPending] = useState<PendingMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [unreadAnchorId, setUnreadAnchorId] = useState<string | null>(null);

  // Scrolling up must not be yanked back down by the auto-scroll effect, so
  // the newest id we have already scrolled past is remembered.
  const pinnedToBottom = useRef(true);

  useEffect(() => {
    if (!conversationId) {
      setMessages([]);
      setPending([]);
      setNextCursor(null);
      setUnreadAnchorId(null);
      setLoading(false);
      return;
    }
    let active = true;
    setLoading(true);
    setError(null);
    setMessages([]);
    setPending([]);
    setNextCursor(null);
    setUnreadAnchorId(null);
    pinnedToBottom.current = true;

    conversationsApi
      .messages(conversationId)
      .then((page) => {
        if (!active) return;
        // Server returns newest-first for cursor paging; the thread reads
        // oldest-first, so flip it and remember where the unread tail starts.
        const ordered = page.items.slice().reverse();
        setMessages(ordered);
        setNextCursor(page.nextCursor);
      })
      .catch((e: unknown) => {
        if (active) setError(e instanceof Error ? e.message : 'Could not load this conversation');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [conversationId]);

  useEffect(() => {
    if (!conversationId) return;
    const handler = ({ conversationId: cid, message }: { conversationId: string; message: Message }) => {
      if (cid !== conversationId) return;
      setMessages((prev) => (prev.some((m) => m.id === message.id) ? prev : [...prev, message]));
      // A message that lands while the thread is scrolled up is the "jump to
      // unread" anchor rather than something to scroll to.
      if (!pinnedToBottom.current) setUnreadAnchorId(message.id);
    };
    socket.on('dm:message', handler);
    return () => {
      socket.off('dm:message', handler);
    };
  }, [socket, conversationId]);

  useEffect(() => {
    if (!conversationId) return;
    conversationsApi.read(conversationId).catch(() => undefined);
  }, [conversationId]);

  const send = useCallback(
    async (content: string, attachment?: { url: string; mime?: string; size?: number }) => {
      if (!conversationId) return;
      const key = `local-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      const kind = attachment ? 'image' : 'text';
      const optimistic: PendingMessage = {
        key,
        content: attachment ? '' : content,
        kind,
        createdAt: new Date().toISOString(),
        status: 'sending',
        attachmentUrl: attachment?.url,
      };
      setPending((prev) => [...prev, optimistic]);
      pinnedToBottom.current = true;

      try {
        const saved = await conversationsApi.send(conversationId, content, {
          kind,
          attachment: attachment
            ? { url: attachment.url, mime: attachment.mime, size: attachment.size }
            : undefined,
        });
        setMessages((prev) => (prev.some((m) => m.id === saved.id) ? prev : [...prev, saved]));
        // Only a confirmed send clears the optimistic row; a failure has to
        // survive so its retry affordance stays on screen.
        setPending((prev) => prev.filter((p) => p.key !== key));
      } catch {
        setPending((prev) =>
          prev.map((p) => (p.key === key ? { ...p, status: 'failed' as const } : p)),
        );
      }
    },
    [conversationId],
  );

  const retry = useCallback(
    (key: string) => {
      const failed = pending.find((p) => p.key === key);
      if (!failed || failed.status !== 'failed') return;
      setPending((prev) => prev.filter((p) => p.key !== key));
      void send(failed.content, failed.attachmentUrl ? { url: failed.attachmentUrl } : undefined);
    },
    [pending, send],
  );

  const discard = useCallback((key: string) => {
    setPending((prev) => prev.filter((p) => p.key !== key));
  }, []);

  const loadOlder = useCallback(async () => {
    if (!conversationId || !nextCursor || loadingOlder) return;
    setLoadingOlder(true);
    try {
      const page = await conversationsApi.messages(conversationId, nextCursor);
      setMessages((prev) => {
        const known = new Set(prev.map((m) => m.id));
        return [...page.items.filter((m) => !known.has(m.id)).reverse(), ...prev];
      });
      setNextCursor(page.nextCursor);
    } catch {
      // Leave the cursor in place so a later scroll can retry.
    } finally {
      setLoadingOlder(false);
    }
  }, [conversationId, nextCursor, loadingOlder]);

  return {
    messages,
    loading,
    loadingOlder,
    error,
    hasOlder: Boolean(nextCursor),
    unreadAnchorId,
    pending,
    send,
    retry,
    discard,
    loadOlder,
    clearUnreadAnchor: useCallback(() => setUnreadAnchorId(null), []),
  };
}

/** The right-hand panel's two independent queries. */
export function useConversationContext(conversationId: string | undefined) {
  const media = useApi<{ items: SharedMediaItem[] }>(
    () => (conversationId ? conversationsApi.media(conversationId) : Promise.resolve({ items: [] })),
    [conversationId],
  );
  const gifts = useApi<GiftHistory>(
    () =>
      conversationId
        ? conversationsApi.gifts(conversationId)
        : Promise.resolve({ items: [], totalSentTokens: 0 }),
    [conversationId],
  );

  return { media, gifts };
}
