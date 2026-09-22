import { useCallback, useEffect, useRef, useState } from 'react';
import type { Message } from '@friend-live/contracts';
import { ChatMessage, Modal, Button } from '@friend-live/ui';
import { getLiveSocket } from '../lib/liveSocket';
import { messagesApi } from '../api/resources';
import { useAuth } from '../auth/AuthContext';

export interface DmChatModalProps {
  /** Null when closed. Conversation id accepted from a chat request. */
  conversationId: string | null;
  peerLabel: string;
  onClose: () => void;
}

/**
 * Compact direct-message thread inside the studio (the accepted private-chat
 * request lands here): REST hydration + live `dm:message` socket updates.
 */
export function DmChatModal({ conversationId, peerLabel, onClose }: DmChatModalProps) {
  const { user } = useAuth();
  const [messages, setMessages] = useState<Message[]>([]);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);

  const merge = useCallback((incoming: Message[]) => {
    setMessages((prev) => {
      const seen = new Set(prev.map((m) => m.id));
      return [...prev, ...incoming.filter((m) => !seen.has(m.id))];
    });
  }, []);

  useEffect(() => {
    if (!conversationId) {
      setMessages([]);
      return;
    }
    let mounted = true;
    void messagesApi
      .messages(conversationId)
      .then((res) => {
        if (mounted) setMessages((res.items ?? []).slice().reverse());
      })
      .catch(() => undefined);
    return () => {
      mounted = false;
    };
  }, [conversationId]);

  useEffect(() => {
    if (!conversationId) return;
    const socket = getLiveSocket();
    const onDm = (p: { conversationId?: string; message: Message }) => {
      if (p.conversationId === conversationId) merge([p.message]);
    };
    socket.on('dm:message', onDm);
    return () => {
      socket.off('dm:message', onDm);
    };
  }, [conversationId, merge]);

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight });
  }, [messages.length]);

  function send() {
    const content = draft.trim();
    if (!content || !conversationId) return;
    setSending(true);
    void messagesApi
      .send(conversationId, content)
      .then((message) => {
        merge([message]);
        setDraft('');
      })
      .catch(() => undefined)
      .finally(() => setSending(false));
  }

  return (
    <Modal open={Boolean(conversationId)} onClose={onClose} title={`Chat with ${peerLabel}`}>
      <div className="fl-stack studio-dm">
        <div className="fl-live-room__chat-list fl-chat" ref={listRef}>
          {messages.length === 0 ? (
            <span className="fl-hint">No messages yet. Say hi.</span>
          ) : (
            messages.map((m) => <ChatMessage key={m.id} message={m} own={m.senderId === user?.id} />)
          )}
        </div>
        <div className="fl-live-room__chat-composer">
          <input
            className="fl-input"
            aria-label="Direct message"
            placeholder={`Message ${peerLabel}…`}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') send();
            }}
          />
          <Button size="sm" disabled={!draft.trim() || sending} aria-label="Send message" onClick={send}>
            <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="m22 2-7 20-4-9-9-4Z" />
              <path d="M22 2 11 13" />
            </svg>
          </Button>
        </div>
      </div>
    </Modal>
  );
}
