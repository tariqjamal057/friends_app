import type { Message } from '@friend-live/contracts';
import { cn } from '../cn';

export interface ChatMessageProps {
  message: Message;
  own: boolean;
}

interface GiftContent {
  giftId?: string;
  giftName?: string;
  iconUrl?: string | null;
  amountTokens?: number;
  senderName?: string;
}

function parseGiftContent(content: string): GiftContent | null {
  try {
    const parsed = JSON.parse(content) as GiftContent;
    if (parsed && typeof parsed === 'object' && parsed.giftName) return parsed;
  } catch {
    // Legacy/plain-text gift lines render as-is.
  }
  return null;
}

export function ChatMessage({ message, own }: ChatMessageProps) {
  const isSystem = message.kind === 'system';
  const isGift = message.kind === 'gift';
  const isModerated = message.status === 'moderated';
  const gift = isGift ? parseGiftContent(message.content) : null;
  return (
    <div
      className={cn(
        'fl-chat-message',
        own && 'fl-chat-message--own',
        isSystem && 'fl-chat-message--system',
        isGift && 'fl-chat-message--gift',
        isModerated && 'fl-chat-message--moderated',
      )}
    >
      <div className="fl-chat-message__bubble">
        {gift ? (
          <span className="fl-row" style={{ gap: 'var(--fl-space-1)', alignItems: 'center' }}>
            <span aria-hidden style={{ fontSize: 'var(--fl-font-lg)' }}>{gift.iconUrl ?? '🎁'}</span>
            <span>
              {gift.senderName ? <strong>{gift.senderName} </strong> : null}
              sent a <strong>{gift.giftName}</strong>
              {typeof gift.amountTokens === 'number' ? ` · ${gift.amountTokens.toLocaleString()} tokens` : ''}
            </span>
            <span className="fl-chat-message__tip-tag">TIP</span>
          </span>
        ) : (
          message.content
        )}
      </div>
      <span className="fl-chat-message__meta">{isSystem ? 'System' : message.sender?.email ?? ''}</span>
    </div>
  );
}
