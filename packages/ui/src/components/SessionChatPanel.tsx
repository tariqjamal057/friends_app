import { useState, type CSSProperties, type ReactNode } from 'react';
import type { Message } from '@friend-live/contracts';
import { ChatMessage } from './ChatMessage';
import { Button } from './Button';
import { cn } from '../cn';

function SendIcon() {
  return (
    <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="m22 2-7 20-4-9-9-4Z" />
      <path d="M22 2 11 13" />
    </svg>
  );
}

export interface SessionChatPanelProps {
  ownUserId?: string | null;
  messagesByRoom: Record<string, Message[]>;
  /** Which send target belongs to the private session thread. */
  sessionId: string;
  /** The creator's public room id (public chat companion of the call). */
  publicRoomId: string;
  /** Placeholder for the composer of each tab. */
  composerLabel?: Partial<Record<'private' | 'public', string>>;
  draft: string;
  onDraftChange: (value: string) => void;
  onSend: (targetRoomId: string) => void;
  header?: ReactNode;
}

const chatTabsStyle: CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  gap: 6,
  width: '100%',
};

/**
 * "Private chat (session) + Public chat (room)" panel for 1:1 calls.
 * Purely presentational: message routing/joins stay in the owning page.
 */
export function SessionChatPanel({
  ownUserId,
  messagesByRoom,
  sessionId,
  publicRoomId,
  composerLabel,
  draft,
  onDraftChange,
  onSend,
  header,
}: SessionChatPanelProps) {
  const [tab, setTab] = useState<'private' | 'public'>('private');
  const target = tab === 'private' ? sessionId : publicRoomId;
  const messages = messagesByRoom[target] ?? [];
  return (
    <div className={cn('fl-live-room__chat-column')} style={{ minWidth: 300, alignSelf: 'stretch' }}>
      <div className="fl-live-room__chat-header">
        <div className="fl-live-room__chat-tabs" style={chatTabsStyle}>
          <button
            className={cn('fl-live-room__chip', tab === 'private' && 'fl-live-room__chip--active')}
            type="button"
            onClick={() => setTab('private')}
          >
            Private chat
          </button>
          <button
            className={cn('fl-live-room__chip', tab === 'public' && 'fl-live-room__chip--active')}
            type="button"
            onClick={() => setTab('public')}
          >
            Public chat
          </button>
        </div>
        {header}
      </div>
      <div className="fl-live-room__chat-panel" style={{ minHeight: 420 }}>
        <div className="fl-live-room__chat-list fl-chat" style={{ minHeight: 280 }}>
          {messages.length === 0 ? (
            <span className="fl-hint">
              {tab === 'private' ? 'No private messages yet.' : 'No messages yet.'}
            </span>
          ) : (
            messages.map((m) => <ChatMessage key={m.id} message={m} own={m.senderId === ownUserId} />)
          )}
        </div>
        <div className="fl-live-room__chat-composer">
          <input
            className="fl-input"
            aria-label={tab === 'private' ? 'Private message' : 'Public chat message'}
            placeholder={tab === 'private'
              ? composerLabel?.private ?? 'Message privately…'
              : composerLabel?.public ?? 'Message the public chat…'}
            value={draft}
            onChange={(e) => onDraftChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && draft.trim()) onSend(target);
            }}
          />
          <Button
            size="sm"
            disabled={!draft.trim()}
            aria-label="Send message"
            onClick={() => onSend(target)}
          >
            <SendIcon />
          </Button>
        </div>
      </div>
    </div>
  );
}
