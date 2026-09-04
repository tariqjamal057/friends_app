import { useState, type FormEvent } from 'react';
import type { SupportMessageDto } from '@friend-live/contracts';
import { Button } from './Button';

export interface TicketThreadProps {
  messages: SupportMessageDto[];
  currentUserId?: string | null;
  onSend?: (message: string) => Promise<void> | void;
  sending?: boolean;
  readOnly?: boolean;
  composerLabel?: string;
}

export function TicketThread({
  messages,
  currentUserId,
  onSend,
  sending,
  readOnly,
  composerLabel = 'Write a reply…',
}: TicketThreadProps) {
  const [draft, setDraft] = useState('');

  const send = async (e: FormEvent) => {
    e.preventDefault();
    const text = draft.trim();
    if (!text || !onSend) return;
    await onSend(text);
    setDraft('');
  };

  return (
    <div className="fl-ticket-thread">
      <ol className="fl-ticket-thread__list" aria-label="Ticket conversation">
        {messages.map((m) => {
          const own = m.senderType === 'user' && m.senderId === currentUserId;
          return (
            <li
              key={m.id}
              className={`fl-ticket-msg${m.senderType === 'support' ? ' fl-ticket-msg--support' : ''}${own ? ' fl-ticket-msg--own' : ''}`}
            >
              <div className="fl-ticket-msg__bubble">
                <p className="fl-ticket-msg__text">{m.message}</p>
                {m.attachmentUrl ? (
                  <a className="fl-ticket-msg__attachment" href={m.attachmentUrl} target="_blank" rel="noreferrer">
                    Attachment
                  </a>
                ) : null}
              </div>
              <span className="fl-ticket-msg__meta">
                {m.senderType === 'support' ? (m.senderName ?? 'Support') : (m.senderName ?? 'You')}
                {' · '}
                {new Date(m.createdAt).toLocaleString()}
              </span>
            </li>
          );
        })}
      </ol>
      {!readOnly && onSend ? (
        <form className="fl-ticket-thread__composer" onSubmit={(e) => void send(e)}>
          <input
            className="fl-input"
            value={draft}
            placeholder={composerLabel}
            aria-label={composerLabel}
            onChange={(e) => setDraft(e.target.value)}
          />
          <Button type="submit" loading={sending} disabled={!draft.trim()}>
            Send
          </Button>
        </form>
      ) : null}
    </div>
  );
}
