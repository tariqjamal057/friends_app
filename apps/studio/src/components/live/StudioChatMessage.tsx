import type { Message } from '@friend-live/contracts';
import type { ChatRole } from '@friend-live/contracts';

export interface StudioChatMessageProps {
  message: Message;
  /** The sender's role in the room, from the `stream:join` role map. */
  role: ChatRole;
  /** True when the line was authored by the signed-in creator. */
  own: boolean;
}

interface GiftContent {
  giftId?: string;
  giftName?: string;
  iconUrl?: string | null;
  amountTokens?: number;
  senderName?: string;
}

function parseGift(content: string): GiftContent | null {
  try {
    const parsed = JSON.parse(content) as GiftContent;
    if (parsed && typeof parsed === 'object' && parsed.giftName) return parsed;
  } catch {
    // A plain-text line, not a gift.
  }
  return null;
}

/** The badge that tells a viewer apart at a glance in a busy room. */
function roleTag(role: ChatRole, own: boolean) {
  if (own || role === 'creator') return '🎤 You';
  if (role === 'moderator') return `🛡 ${'Mod'}`;
  if (role === 'vip') return '⭐ VIP';
  return null;
}

/**
 * Avatar, or the sender's initial when they have no picture. A row of
 * identical grey discs reads as a loading state; a row of initials reads
 * as people.
 */
function Avatar({ src, name, role }: { src?: string | null; name: string; role: ChatRole }) {
  if (src) return <img className="studio-bubble__avatar" src={src} alt="" />;
  return (
    <span className={`studio-bubble__avatar studio-bubble__initial studio-bubble__initial--${role}`} aria-hidden="true">
      {name.trim().charAt(0).toUpperCase() || '?'}
    </span>
  );
}

/**
 * A chat line in the studio's dark room. Bubbles are tinted by the sender's
 * role so a creator can pick out a moderator's word or a VIP's tip without
 * reading names — the roles that matter operationally are the ones that get
 * colour.
 */
export function StudioChatMessage({ message, role, own }: StudioChatMessageProps) {
  const gift = message.kind === 'gift' ? parseGift(message.content) : null;
  const tag = roleTag(role, own);
  const modifier = own || role === 'creator' ? 'own' : role === 'moderator' ? 'mod' : role === 'vip' ? 'vip' : 'free';

  if (message.kind === 'system') {
    return <div className="studio-bubble studio-bubble--system">{message.content}</div>;
  }

  const name = message.sender?.displayName ?? message.sender?.email ?? 'Someone';

  return (
    <div className={`studio-bubble studio-bubble--${modifier}${message.status === 'moderated' ? ' studio-bubble--moderated' : ''}`}>
      <Avatar src={message.sender?.avatarUrl} name={name} role={own ? 'creator' : role} />
      <div className="studio-bubble__text">
        <b>{tag ?? name}</b>{' '}
        {gift ? (
          <>
            sent <b>{gift.giftName}</b>
            {typeof gift.amountTokens === 'number' ? ` · ${gift.amountTokens.toLocaleString()} tokens` : ''}
          </>
        ) : (
          message.content
        )}
      </div>
    </div>
  );
}

/**
 * A tip that arrived while the creator was on another tab. Rendered as a
 * standalone line rather than a bubble so a gift reads as an event in the
 * room, not as something someone typed.
 */
export function TipLine({ name, gift, tokens }: { name: string; gift: string; tokens: number }) {
  return (
    <div className="studio-deck__gift studio-deck__gift--amber">
      <span aria-hidden="true">🎁</span>
      <span>
        <b>{name}</b> sent <b>{gift}</b> · {tokens.toLocaleString()} tokens
      </span>
    </div>
  );
}
