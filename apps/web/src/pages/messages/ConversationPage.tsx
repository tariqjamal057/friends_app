import { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Button, ChatMessage, ErrorState, Skeleton } from '@friend-live/ui';
import type { Message } from '@friend-live/contracts';
import { conversationsApi } from '../../api/resources';
import { useApi } from '../../lib/useApi';
import { useSocket } from '../../lib/useSocket';
import { useAuth } from '../../auth/AuthContext';

export function ConversationPage() {
  const { conversationId } = useParams<{ conversationId: string }>();
  const navigate = useNavigate();
  const socket = useSocket();
  const { user } = useAuth();
  const { data, loading, error, refetch } = useApi(
    () => conversationsApi.messages(conversationId!),
    [conversationId],
  );
  const [messages, setMessages] = useState<Message[]>([]);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (data) setMessages(data.items.slice().reverse());
  }, [data]);

  useEffect(() => {
    conversationsApi.read(conversationId!).catch(() => undefined);
  }, [conversationId]);

  useEffect(() => {
    const handler = ({ conversationId: cid, message }: { conversationId: string; message: Message }) => {
      if (cid !== conversationId) return;
      setMessages((prev) => (prev.some((m) => m.id === message.id) ? prev : [...prev, message]));
    };
    socket.on('dm:message', handler);
    return () => {
      socket.off('dm:message', handler);
    };
  }, [socket, conversationId]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  async function send() {
    const content = draft.trim();
    if (!content) return;
    setSending(true);
    try {
      await conversationsApi.send(conversationId!, content);
      setDraft('');
    } finally {
      setSending(false);
    }
  }

  if (loading) return <Skeleton height={400} />;
  if (error) return <ErrorState message={error} retryLabel="Retry" onRetry={refetch} />;

  return (
    <div className="fl-page fl-page--lg">
      <div className="fl-card" style={{ display: 'flex', flexDirection: 'column', height: '75vh' }}>
        <div className="fl-card__body fl-toolbar" style={{ borderBottom: '1px solid var(--fl-neutral-200)' }}>
          <Button variant="ghost" size="sm" onClick={() => navigate('/messages')}>
            ← Back
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              conversationsApi.archive(conversationId!).then(() => navigate('/messages'));
            }}
          >
            Archive
          </Button>
        </div>
        <div className="fl-chat" style={{ flex: 1, overflowY: 'auto', padding: 'var(--fl-space-3)' }}>
          {messages.length === 0 ? (
            <span className="fl-muted" style={{ fontSize: 'var(--fl-font-sm)' }}>Say hello.</span>
          ) : (
            messages.map((m) => <ChatMessage key={m.id} message={m} own={m.senderId === user?.id} />)
          )}
          <div ref={bottomRef} />
        </div>
        <div className="fl-row" style={{ padding: 'var(--fl-space-3)', borderTop: '1px solid var(--fl-neutral-200)' }}>
          <input
            className="fl-input"
            placeholder="Send a message"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && draft.trim()) void send();
            }}
          />
          <Button onClick={send} loading={sending} disabled={!draft.trim()}>
            Send
          </Button>
        </div>
      </div>
    </div>
  );
}
